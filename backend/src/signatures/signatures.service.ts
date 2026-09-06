import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthService } from '../auth/auth.service.js';
import { AuthUser } from '../auth/current-user.decorator.js';
import { isDepartmentScoped } from '../common/approval-eligibility.js';
import { NotificationsService } from '../notifications/notifications.service.js';

const ESCALATION_DELAY_MS = 72 * 60 * 60 * 1000;

@Injectable()
export class SignaturesService {
  constructor(
    private prisma: PrismaService,
    private authService: AuthService,
    private jwt: JwtService,
    private notifications: NotificationsService,
    @InjectQueue('escalations') private escalationQueue: Queue
  ) {}

  private async loadPendingStep(stepId: string) {
    const step = await this.prisma.approvalStep.findUnique({
      where: { id: stepId },
      include: { request: { include: { requester: true } } },
    });

    if (!step || step.status !== 'pending') {
      throw new BadRequestException('El paso de aprobación no es válido o no está pendiente');
    }

    return step;
  }

  private authorize(currentUser: AuthUser, step: Awaited<ReturnType<typeof this.loadPendingStep>>) {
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

  async signApproval(currentUser: AuthUser, stepId: string, pin: string, ipAddress: string) {
    await this.authService.verifyPin(currentUser.id, pin);
    const step = await this.loadPendingStep(stepId);
    this.authorize(currentUser, step);

    const token = await this.jwt.signAsync(
      { userId: currentUser.id, stepId, action: 'approve', timestamp: new Date().toISOString() },
      { expiresIn: '10y' }
    );

    await this.prisma.signature.create({
      data: { userId: currentUser.id, stepId, token, ipAddress, action: 'approve' },
    });

    await this.prisma.approvalStep.update({
      where: { id: stepId },
      data: { status: 'approved', signedAt: new Date(), signatureToken: token },
    });

    await this.escalationQueue.remove(stepId).catch(() => undefined);

    const nextStep = await this.prisma.approvalStep.findFirst({
      where: { requestId: step.requestId, stepOrder: step.stepOrder + 1 },
    });

    if (nextStep) {
      await this.prisma.approvalStep.update({
        where: { id: nextStep.id },
        data: { status: 'pending' },
      });
      await this.escalationQueue.add(
        'check-timeout',
        { stepId: nextStep.id },
        { delay: ESCALATION_DELAY_MS, jobId: nextStep.id }
      );
      await this.notifications.notifyApprovalPending(
        nextStep.approverRole,
        step.request.requester.department,
        `Solicitud de ${step.request.type === 'expense' ? 'rendición de gastos' : 'vacaciones'} pendiente de tu aprobación.`,
        step.requestId
      );
    } else {
      await this.prisma.request.update({
        where: { id: step.requestId },
        data: { status: 'approved' },
      });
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
    const step = await this.loadPendingStep(stepId);
    this.authorize(currentUser, step);

    const token = await this.jwt.signAsync(
      { userId: currentUser.id, stepId, action: 'reject', timestamp: new Date().toISOString() },
      { expiresIn: '10y' }
    );

    await this.prisma.signature.create({
      data: { userId: currentUser.id, stepId, token, ipAddress, action: 'reject', reason },
    });

    await this.prisma.approvalStep.update({
      where: { id: stepId },
      data: { status: 'rejected', signedAt: new Date(), signatureToken: token, comments: reason },
    });

    await this.escalationQueue.remove(stepId).catch(() => undefined);

    // Un rechazo cierra la solicitud: los pasos posteriores que aún no empezaron no tienen sentido.
    await this.prisma.approvalStep.updateMany({
      where: { requestId: step.requestId, stepOrder: { gt: step.stepOrder }, status: 'waiting' },
      data: { status: 'skipped' },
    });

    await this.prisma.request.update({
      where: { id: step.requestId },
      data: { status: 'rejected' },
    });

    await this.notifications.notifyUser(
      step.request.requesterId,
      'request_rejected',
      `Tu solicitud fue rechazada: ${reason}`,
      step.requestId
    );

    return { success: true };
  }
}
