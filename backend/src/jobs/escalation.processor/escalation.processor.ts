import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service.js';
import { NotificationsService } from '../../notifications/notifications.service.js';

interface CheckTimeoutJob {
  stepId: string;
}

// Rol de respaldo notificado cuando un paso se escala: al no existir una jerarquía de
// "jefe directo" explícita en el modelo, Gerencia (rol a nivel de toda la empresa) actúa
// como responsable por defecto de destrabar solicitudes estancadas.
const ESCALATION_FALLBACK_ROLE = 'gerencia';

@Processor('escalations')
export class EscalationProcessor extends WorkerHost {
  private readonly logger = new Logger(EscalationProcessor.name);

  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService
  ) {
    super();
  }

  async process(job: Job<CheckTimeoutJob>) {
    if (job.name !== 'check-timeout') return;

    const { stepId } = job.data;
    const step = await this.prisma.approvalStep.findUnique({
      where: { id: stepId },
      include: { request: { include: { requester: true } } },
    });

    // El paso ya fue resuelto (firmado) antes de que venciera el plazo: no hay nada que escalar.
    if (!step || step.status !== 'pending') {
      return;
    }

    await this.prisma.approvalStep.update({
      where: { id: stepId },
      data: {
        status: 'escalated',
        comments: 'Escalado automáticamente: no fue firmado dentro del plazo de 72 horas.',
      },
    });

    await this.prisma.request.update({
      where: { id: step.requestId },
      data: { status: 'escalated' },
    });

    this.logger.warn(
      `Paso ${stepId} (rol requerido: ${step.approverRole}) escalado por inactividad. Solicitud ${step.requestId} marcada como 'escalated'.`
    );

    await this.notifications.notifyUser(
      step.request.requesterId,
      'request_escalated',
      `Tu solicitud lleva más de 72 horas esperando aprobación de ${step.approverRole} y fue escalada.`,
      step.requestId
    );

    const fallbackApprovers = await this.prisma.user.findMany({
      where: { role: ESCALATION_FALLBACK_ROLE },
      select: { id: true },
    });
    await this.notifications.notifyUsers(
      fallbackApprovers.map((u) => u.id),
      'request_escalated',
      `La solicitud de ${step.request.requester.name} lleva más de 72 horas esperando aprobación de ${step.approverRole}.`,
      step.requestId
    );
  }
}
