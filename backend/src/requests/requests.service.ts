import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { WorkflowService } from '../workflow/workflow.service.js';
import { RequestDataDto } from './dto/create-request.dto.js';

@Injectable()
export class RequestsService {
  constructor(
    private prisma: PrismaService,
    private workflow: WorkflowService
  ) {}

  async createRequest(data: RequestDataDto, type: string, requesterId: string, requesterDepartment: string) {
    // 1. Crear solicitud inicial como borrador
    const request = await this.prisma.request.create({
      data: {
        type,
        requesterId,
        status: 'draft',
        data: data as object,
      },
    });

    // 2. Ejecutar motor de reglas para generar el flujo (State Machine)
    await this.workflow.generateStepsForRequest(request.id, data, type, requesterDepartment);

    // 3. Retornar la solicitud con sus pasos generados
    return this.prisma.request.findUnique({
      where: { id: request.id },
      include: { steps: { orderBy: { stepOrder: 'asc' } } },
    });
  }

  async getRequests(skip: number, take: number) {
    const [items, total] = await Promise.all([
      this.prisma.request.findMany({
        include: { steps: true, requester: { select: { id: true, name: true, department: true, role: true } } },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.request.count(),
    ]);
    return { items, total, skip, take };
  }

  async getRequestsForUser(userId: string, skip: number, take: number) {
    const [items, total] = await Promise.all([
      this.prisma.request.findMany({
        where: { requesterId: userId },
        include: { steps: { orderBy: { stepOrder: 'asc' } } },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.request.count({ where: { requesterId: userId } }),
    ]);
    return { items, total, skip, take };
  }

  /** Conteo por estado sobre el total de solicitudes, independiente de la paginación de la lista. */
  async getStats() {
    const grouped = await this.prisma.request.groupBy({ by: ['status'], _count: true });
    const counts: Record<string, number> = {};
    for (const row of grouped) counts[row.status] = row._count;
    const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
    return { total, byStatus: counts };
  }
}
