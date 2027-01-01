import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { WorkflowService } from '../workflow/workflow.service.js';
import { RequestDataDto } from './dto/create-request.dto.js';
import { ACTIONABLE_STATUSES, awaitingSignatureWhere, signingDenial } from '../common/approval-eligibility.js';
import { countBusinessDays } from '../common/business-days.js';
import { PUBLIC_STEPS } from '../common/public-step.js';
import { visibleRequestsWhere } from '../common/request-visibility.js';
import { AuthUser } from '../auth/current-user.decorator.js';

@Injectable()
export class RequestsService {
  constructor(
    private prisma: PrismaService,
    private workflow: WorkflowService
  ) {}

  async createRequest(data: RequestDataDto, type: string, requesterId: string, requesterDepartment: string) {
    const requestData = type === 'vacation' ? this.withVacationDays(data) : data;
    const requester = { id: requesterId, department: requesterDepartment };

    // Plan first: a request nobody can approve is refused before anything is stored.
    const approverRoles = await this.workflow.planSteps(requestData, type, requester);

    const request = await this.prisma.request.create({
      data: { type, requesterId, status: 'draft', data: requestData as object },
    });
    await this.workflow.generateStepsForRequest(request.id, approverRoles, type, requester);

    return this.prisma.request.findUnique({
      where: { id: request.id },
      include: { steps: PUBLIC_STEPS },
    });
  }

  /** The day count drives approval rules and exports, so it is never taken from the client. */
  private withVacationDays(data: RequestDataDto) {
    const days = countBusinessDays(data.startDate, data.endDate);
    if (!days) {
      throw new BadRequestException('Indica un rango de fechas válido con al menos un día hábil');
    }
    return { ...data, days };
  }

  async getRequests(user: AuthUser, skip: number, take: number) {
    return this.listFor(user, visibleRequestsWhere(user), skip, take);
  }

  /** Requests with a step the user can sign right now. */
  async getPendingApprovals(user: AuthUser, skip: number, take: number) {
    return this.listFor(user, awaitingSignatureWhere(user), skip, take);
  }

  private async listFor(user: AuthUser, where: Prisma.RequestWhereInput, skip: number, take: number) {
    const [items, total] = await Promise.all([
      this.prisma.request.findMany({
        where,
        include: { steps: PUBLIC_STEPS, requester: { select: { id: true, name: true, department: true, role: true } } },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.request.count({ where }),
    ]);

    const withPermissions = items.map((request) => ({
      ...request,
      steps: request.steps.map((step) => ({
        ...step,
        canSign:
          ACTIONABLE_STATUSES.includes(step.status) &&
          signingDenial(user, step, {
            requesterId: request.requesterId,
            requesterDepartment: request.requester.department,
          }) === null,
      })),
    }));
    return { items: withPermissions, total, skip, take };
  }

  async getRequestsForUser(userId: string, skip: number, take: number) {
    const [items, total] = await Promise.all([
      this.prisma.request.findMany({
        where: { requesterId: userId },
        include: { steps: PUBLIC_STEPS },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.request.count({ where: { requesterId: userId } }),
    ]);
    return { items, total, skip, take };
  }

  /** Conteo por estado sobre las solicitudes visibles, independiente de la paginación de la lista. */
  async getStats(user: AuthUser) {
    const grouped = await this.prisma.request.groupBy({
      by: ['status'],
      where: visibleRequestsWhere(user),
      _count: true,
    });
    const counts: Record<string, number> = {};
    for (const row of grouped) counts[row.status] = row._count;
    const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
    return { total, byStatus: counts };
  }
}
