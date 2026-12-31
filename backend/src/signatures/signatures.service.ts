import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthService } from '../auth/auth.service.js';
import { signatureKey } from '../auth/signature-key.js';
import { AuthUser } from '../auth/current-user.decorator.js';
import { ESCALATION_FALLBACK_ROLE, isDepartmentScoped } from '../common/approval-eligibility.js';
import { NotificationsService } from '../notifications/notifications.service.js';

const ESCALATION_DELAY_MS = 72 * 60 * 60 * 1000;
const ACTIONABLE_STATUSES = ['pending', 'escalated'];
const STEP_NOT_ACTIONABLE = 'El paso de aprobación no es válido o no está pendiente';

type PendingStep = Prisma.ApprovalStepGetPayload<{ include: { request: { include: { requester: true } } } }>;

@Injectable()
export class SignaturesService {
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

  private authorize(currentUser: AuthUser, step: PendingStep) {
    if (step.request.requesterId === currentUser.id) {
      throw new ForbiddenException('No puedes aprobar ni rechazar tu propia solicitud');
    }

    if (step.status === 'escalated' && currentUser.role === ESCALATION_FALLBACK_ROLE) return;

    if (step.assignedTo) {
      if (step.assignedTo !== currentUser.id) {
        throw new ForbiddenException('No tienes permisos para firmar este paso de aprobación');
      }
      return;
    }

    if (step.approverRole !== currentUser.role) {
      throw new ForbiddenException('No tienes permisos para firmar este paso de aprobación');
    }

    if (isDepartmentScoped(step.approverRole) && currentUser.department !== step.request.requester.department) {
      throw new ForbiddenException('Solo puedes aprobar solicitudes de tu propio departamento');
    }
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
    await this.authService.verifyPin(currentUser.id, pin);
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

    await this.escalationQueue.remove(stepId).catch(() => undefined);

    if (nextStep) {
      await this.escalationQueue.add(
        'check-timeout',
        { stepId: nextStep.id },
        { delay: ESCALATION_DELAY_MS, jobId: nextStep.id }
      );
      await this.notifications.notifyApprovalPending(
        nextStep.approverRole,
        step.request.requester.department,
        `Solicitud de ${step.request.type === 'expense' ? 'rendición de gastos' : 'vacaciones'} pendiente de tu aprobación.`,
        step.requestId,
        step.request.requesterId
      );
    } else {
      await this.notifications.notifyUser(
        step.request.requesterId,
        'request_approved',
        'Tu solicitud fue aprobada en su totalidad.',
        step.requestId
      );
    }

    return { success: true };
  }

  async rejectApproval(currentUser: AuthUser, stepId: string, pin: string, reason: string, ipAddress: string) {
    await this.authService.verifyPin(currentUser.id, pin);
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

    await this.escalationQueue.remove(stepId).catch(() => undefined);

    await this.notifications.notifyUser(
      step.request.requesterId,
      'request_rejected',
      `Tu solicitud fue rechazada: ${reason}`,
      step.requestId
    );

    return { success: true };
  }
}
