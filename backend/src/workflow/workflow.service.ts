import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { NotificationsService } from '../notifications/notifications.service.js';

const REQUEST_TYPE_LABEL: Record<string, string> = {
  expense: 'rendición de gastos',
  vacation: 'vacaciones',
};

const ESCALATION_DELAY_MS = 72 * 60 * 60 * 1000;
const BASE_STEPS_BY_TYPE: Record<string, { role: string; order: number }[]> = {
  vacation: [{ role: 'jefatura', order: 1 }],
  expense: [{ role: 'jefatura', order: 1 }],
};

@Injectable()
export class WorkflowService {
  constructor(
    private prisma: PrismaService,
    @InjectQueue('escalations') private escalationQueue: Queue,
    private notifications: NotificationsService
  ) {}

  /**
   * Genera los pasos de aprobación para una solicitud basada en reglas dinámicas
   */
  async generateStepsForRequest(
    requestId: string,
    requestData: Record<string, any>,
    type: string,
    requesterDepartment: string
  ) {
    // 1. Obtener las reglas activas para este tipo de solicitud, ordenadas por prioridad
    const rules = await this.prisma.approvalRule.findMany({
      where: { isActive: true, type },
      orderBy: { priority: 'asc' },
    });

    // 2. Definir los pasos base según el tipo
    let steps = (BASE_STEPS_BY_TYPE[type] ?? []).map((s) => ({ ...s }));

    // 3. Evaluar el motor de reglas (State Machine simple)
    for (const rule of rules) {
      const condition = rule.condition as Record<string, any>;
      const actions = rule.actions as Record<string, any>;

      const fieldVal = requestData[condition.field];
      let matches = false;

      switch (condition.operator) {
        case '>':
          matches = fieldVal > condition.value;
          break;
        case '<':
          matches = fieldVal < condition.value;
          break;
        case '==':
          matches = fieldVal === condition.value;
          break;
      }

      if (matches) {
        if (actions.addStep && !steps.some((s) => s.role === actions.addStep)) {
          // Agregar un nuevo rol a la cadena de aprobación
          steps.push({ role: actions.addStep, order: steps.length + 1 });
        }
        if (actions.skipStep) {
          // Remover un rol si se cumple la condición
          steps = steps.filter((s) => s.role !== actions.skipStep);
          // Re-ordenar
          steps.forEach((s, i) => (s.order = i + 1));
        }
      }
    }

    // 4. Crear los pasos en la base de datos
    for (const step of steps) {
      const createdStep = await this.prisma.approvalStep.create({
        data: {
          requestId,
          stepOrder: step.order,
          approverRole: step.role,
          status: step.order === 1 ? 'pending' : 'waiting', // Solo el paso 1 está pendiente inicialmente
        },
      });

      if (step.order === 1) {
        await this.escalationQueue.add(
          'check-timeout',
          { stepId: createdStep.id },
          { delay: ESCALATION_DELAY_MS, jobId: createdStep.id }
        );
        await this.notifications.notifyApprovalPending(
          step.role,
          requesterDepartment,
          `Nueva solicitud de ${REQUEST_TYPE_LABEL[type] ?? type} pendiente de tu aprobación.`,
          requestId
        );
      }
    }

    // 5. Actualizar el estado de la solicitud principal
    await this.prisma.request.update({
      where: { id: requestId },
      data: { status: steps.length > 0 ? 'pending' : 'approved' },
    });
  }
}
