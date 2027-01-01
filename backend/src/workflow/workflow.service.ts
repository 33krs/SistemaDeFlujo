import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { bestEffort } from '../common/best-effort.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { NotificationsService } from '../notifications/notifications.service.js';
import { ESCALATION_FALLBACK_ROLE, findEligibleApprovers } from '../common/approval-eligibility.js';

const REQUEST_TYPE_LABEL: Record<string, string> = {
  expense: 'rendición de gastos',
  vacation: 'vacaciones',
};

const ESCALATION_DELAY_MS = 72 * 60 * 60 * 1000;
const BASE_STEPS_BY_TYPE: Record<string, string[]> = {
  vacation: ['jefatura'],
  expense: ['jefatura'],
};

export interface Requester {
  id: string;
  department: string;
}

@Injectable()
export class WorkflowService {
  private readonly logger = new Logger(WorkflowService.name);

  constructor(
    private prisma: PrismaService,
    @InjectQueue('escalations') private escalationQueue: Queue,
    private notifications: NotificationsService
  ) {}

  /**
   * Returns the approver roles for a request, in signing order, applying the dynamic rules.
   * It only reads, so callers can refuse a request before persisting anything.
   */
  async planSteps(requestData: Record<string, any>, type: string, requester: Requester): Promise<string[]> {
    const rules = await this.prisma.approvalRule.findMany({
      where: { isActive: true, type },
      orderBy: { priority: 'asc' },
    });

    let roles = (BASE_STEPS_BY_TYPE[type] ?? []).slice();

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
        if (actions.addStep && !roles.includes(actions.addStep)) roles.push(actions.addStep);
        if (actions.skipStep) roles = roles.filter((role) => role !== actions.skipStep);
      }
    }

    const assigned: string[] = [];
    for (const role of roles) {
      const approverRole = await this.resolveApproverRole(role, requester);
      if (!assigned.includes(approverRole)) assigned.push(approverRole);
    }
    return assigned;
  }

  /** Persists the planned steps and opens the first one. */
  async generateStepsForRequest(requestId: string, roles: string[], type: string, requester: Requester) {
    for (const [index, approverRole] of roles.entries()) {
      const createdStep = await this.prisma.approvalStep.create({
        data: {
          requestId,
          stepOrder: index + 1,
          approverRole,
          status: index === 0 ? 'pending' : 'waiting',
        },
      });

      if (index === 0) {
        await bestEffort(this.logger, `Escalation timer of step ${createdStep.id}`, () =>
          this.escalationQueue.add(
            'check-timeout',
            { stepId: createdStep.id },
            { delay: ESCALATION_DELAY_MS, jobId: createdStep.id }
          )
        );
        await bestEffort(this.logger, `Approver notification of step ${createdStep.id}`, () =>
          this.notifications.notifyApprovalPending(
            approverRole,
            requester.department,
            `Nueva solicitud de ${REQUEST_TYPE_LABEL[type] ?? type} pendiente de tu aprobación.`,
            requestId,
            requester.id
          )
        );
      }
    }

    await this.prisma.request.update({
      where: { id: requestId },
      data: { status: roles.length > 0 ? 'pending' : 'approved' },
    });
  }

  /** A requester never approves their own request: without another approver, gerencia takes the step. */
  private async resolveApproverRole(role: string, requester: Requester): Promise<string> {
    if (await this.hasOtherApprover(role, requester)) return role;
    if (role !== ESCALATION_FALLBACK_ROLE && (await this.hasOtherApprover(ESCALATION_FALLBACK_ROLE, requester))) {
      return ESCALATION_FALLBACK_ROLE;
    }
    throw new BadRequestException(
      `No hay nadie que pueda aprobar esta solicitud (rol requerido: ${role}). Pide que se registre un aprobador.`
    );
  }

  private async hasOtherApprover(role: string, requester: Requester) {
    const approvers = await findEligibleApprovers(this.prisma, role, requester.department);
    return approvers.some((approver) => approver.id !== requester.id);
  }
}
