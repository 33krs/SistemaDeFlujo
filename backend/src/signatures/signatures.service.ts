import { BadRequestException, ForbiddenException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthService } from '../auth/auth.service.js';
import { signatureKey } from '../auth/signature-key.js';
import { bestEffort } from '../common/best-effort.js';
import { AuthUser } from '../auth/current-user.decorator.js';
import { ACTIONABLE_STATUSES, signingDenial } from '../common/approval-eligibility.js';
import { NotificationsService } from '../notifications/notifications.service.js';

const ESCALATION_DELAY_MS = 72 * 60 * 60 * 1000;
const STEP_NOT_ACTIONABLE = 'El paso de aprobación no es válido o no está pendiente';

type PendingStep = Prisma.ApprovalStepGetPayload<{ include: { request: { include: { requester: true } } } }>;

@Injectable()
export class SignaturesService {
  private readonly logger = new Logger(SignaturesService.name);

  constructor(
    private prisma: PrismaService,
    private authService: AuthService,
    private jwt: JwtService,
    private config: ConfigService,
    private notifications: NotificationsService,
    @InjectQueue('escalations') private escalationQueue: Queue
  ) {}

  private async loadActionableStep(stepId: string) {
    const step = await this.prisma.approvalStep.findUnique({
      where: { id: stepId },
      include: { request: { include: { requester: true } } },
    });

    if (!step || !ACTIONABLE_STATUSES.includes(step.status)) {
      throw new BadRequestException(STEP_NOT_ACTIONABLE);
    }

    return step;
  }

  /** A wrong PIN must not answer 401: the session is valid and clients would end it. */
  private async checkPin(userId: string, pin: string) {
    try {
      await this.authService.verifyPin(userId, pin);
    } catch (e) {
      if (e instanceof UnauthorizedException) throw new ForbiddenException(e.message);
      throw e;
    }
  }

  private authorize(currentUser: AuthUser, step: PendingStep) {
    const denial = signingDenial(currentUser, step, {
      requesterId: step.request.requesterId,
      requesterDepartment: step.request.requester.department,
    });
    if (denial) throw new ForbiddenException(denial);
  }

  /** Only one concurrent signer can move the step out of the status it was read in. */
  private async claimStep(tx: Prisma.TransactionClient, step: PendingStep, data: Prisma.ApprovalStepUpdateManyMutationInput) {
    const { count } = await tx.approvalStep.updateMany({ where: { id: step.id, status: step.status }, data });
    if (count !== 1) throw new BadRequestException(STEP_NOT_ACTIONABLE);
  }

  private signToken(userId: string, stepId: string, action: 'approve' | 'reject') {
    return this.jwt.signAsync(
      { userId, stepId, action, timestamp: new Date().toISOString() },
      { expiresIn: '10y', secret: signatureKey(this.config.getOrThrow<string>('JWT_SECRET')) }
    );
  }

  async signApproval(currentUser: AuthUser, stepId: string, pin: string, ipAddress: string) {
    await this.checkPin(currentUser.id, pin);
    const step = await this.loadActionableStep(stepId);
    this.authorize(currentUser, step);

    const token = await this.signToken(currentUser.id, stepId, 'approve');

    const nextStep = await this.prisma.$transaction(async (tx) => {
      await this.claimStep(tx, step, { status: 'approved', signedAt: new Date(), signatureToken: token });
      await tx.signature.create({
        data: { userId: currentUser.id, stepId, token, ipAddress, action: 'approve' },
      });

      const next = await tx.approvalStep.findFirst({
        where: { requestId: step.requestId, stepOrder: step.stepOrder + 1 },
      });
      if (next) {
        await tx.approvalStep.update({ where: { id: next.id }, data: { status: 'pending' } });
      }
      // Also brings an escalated request back to pending.
      await tx.request.update({
        where: { id: step.requestId },
        data: { status: next ? 'pending' : 'approved' },
      });
      return next;
    });

    await bestEffort(this.logger, `Removing the escalation timer of step ${stepId}`, () =>
      this.escalationQueue.remove(stepId)
    );

    if (nextStep) {
      await bestEffort(this.logger, `Escalation timer of step ${nextStep.id}`, () =>
        this.escalationQueue.add(
          'check-timeout',
          { stepId: nextStep.id },
          { delay: ESCALATION_DELAY_MS, jobId: nextStep.id }
        )
      );
      await bestEffort(this.logger, `Approver notification of step ${nextStep.id}`, () =>
        this.notifications.notifyApprovalPending(
          nextStep.approverRole,
          step.request.requester.department,
          `Solicitud de ${step.request.type === 'expense' ? 'rendición de gastos' : 'vacaciones'} pendiente de tu aprobación.`,
          step.requestId,
          step.request.requesterId
        )
      );
    } else {
      await bestEffort(this.logger, `Approval notification of request ${step.requestId}`, () =>
        this.notifications.notifyUser(
          step.request.requesterId,
          'request_approved',
          'Tu solicitud fue aprobada en su totalidad.',
          step.requestId
        )
      );
    }

    return { success: true };
  }

  async rejectApproval(currentUser: AuthUser, stepId: string, pin: string, reason: string, ipAddress: string) {
    await this.checkPin(currentUser.id, pin);
    const step = await this.loadActionableStep(stepId);
    this.authorize(currentUser, step);

    const token = await this.signToken(currentUser.id, stepId, 'reject');

    await this.prisma.$transaction(async (tx) => {
      await this.claimStep(tx, step, { status: 'rejected', signedAt: new Date(), signatureToken: token, comments: reason });
      await tx.signature.create({
        data: { userId: currentUser.id, stepId, token, ipAddress, action: 'reject', reason },
      });
      // Un rechazo cierra la solicitud: los pasos posteriores que aún no empezaron no tienen sentido.
      await tx.approvalStep.updateMany({
        where: { requestId: step.requestId, stepOrder: { gt: step.stepOrder }, status: 'waiting' },
        data: { status: 'skipped' },
      });
      await tx.request.update({ where: { id: step.requestId }, data: { status: 'rejected' } });
    });

    await bestEffort(this.logger, `Removing the escalation timer of step ${stepId}`, () =>
      this.escalationQueue.remove(stepId)
    );

    await bestEffort(this.logger, `Rejection notification of request ${step.requestId}`, () =>
      this.notifications.notifyUser(
        step.request.requesterId,
        'request_rejected',
        `Tu solicitud fue rechazada: ${reason}`,
        step.requestId
      )
    );

    return { success: true };
  }
}
