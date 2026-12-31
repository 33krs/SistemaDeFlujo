import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { getQueueToken } from '@nestjs/bullmq';
import { WorkflowService } from './workflow.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';

describe('WorkflowService', () => {
  let service: WorkflowService;
  let prisma: {
    approvalRule: { findMany: ReturnType<typeof vi.fn> };
    approvalStep: { create: ReturnType<typeof vi.fn> };
    request: { update: ReturnType<typeof vi.fn> };
    user: { findMany: ReturnType<typeof vi.fn> };
  };
  let queue: { add: ReturnType<typeof vi.fn> };
  let notifications: { notifyApprovalPending: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    prisma = {
      approvalRule: { findMany: vi.fn().mockResolvedValue([]) },
      approvalStep: { create: vi.fn().mockImplementation(({ data }) => Promise.resolve({ id: `step-${data.stepOrder}`, ...data })) },
      request: { update: vi.fn().mockResolvedValue({}) },
      user: { findMany: vi.fn().mockImplementation(({ where }) => Promise.resolve([{ id: `${where.role}-1` }])) },
    };
    queue = { add: vi.fn().mockResolvedValue({}) };
    notifications = { notifyApprovalPending: vi.fn().mockResolvedValue(undefined) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WorkflowService,
        { provide: PrismaService, useValue: prisma },
        { provide: getQueueToken('escalations'), useValue: queue },
        { provide: NotificationsService, useValue: notifications },
      ],
    }).compile();

    service = module.get<WorkflowService>(WorkflowService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  const requester = { id: 'requester-1', department: 'Operaciones' };
  const gerenciaOver50k = {
    id: 1,
    type: 'expense',
    condition: { field: 'amount', operator: '>', value: 50000 },
    actions: { addStep: 'gerencia' },
    priority: 1,
    isActive: true,
    name: 'x',
  };

  it('only applies rules that match the request type', async () => {
    // Prisma filters by `type`, so a vacation-only rule is never returned for an expense.
    const roles = await service.planSteps({ amount: 999 }, 'expense', requester);

    expect(prisma.approvalRule.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { isActive: true, type: 'expense' } })
    );
    expect(roles).toEqual(['jefatura']);
  });

  it('adds an extra step when a matching rule condition is met', async () => {
    prisma.approvalRule.findMany.mockResolvedValue([gerenciaOver50k]);

    await expect(service.planSteps({ amount: 100000 }, 'expense', requester)).resolves.toEqual(['jefatura', 'gerencia']);
  });

  it('gives gerencia the step when the requester is its only eligible approver, without repeating it', async () => {
    prisma.approvalRule.findMany.mockResolvedValue([gerenciaOver50k]);

    await expect(
      service.planSteps({ amount: 100000 }, 'expense', { id: 'jefatura-1', department: 'Operaciones' })
    ).resolves.toEqual(['gerencia']);
  });

  it('refuses to plan a request that nobody else can approve', async () => {
    prisma.user.findMany.mockResolvedValue([{ id: 'requester-1' }]);

    await expect(service.planSteps({}, 'expense', requester)).rejects.toThrow(BadRequestException);
  });

  it('opens the first step, schedules its escalation and notifies its approvers', async () => {
    await service.generateStepsForRequest('req-1', ['jefatura', 'gerencia'], 'expense', requester);

    expect(prisma.approvalStep.create).toHaveBeenCalledTimes(2);
    expect(queue.add).toHaveBeenCalledWith('check-timeout', { stepId: 'step-1' }, expect.objectContaining({ jobId: 'step-1' }));
    expect(notifications.notifyApprovalPending).toHaveBeenCalledWith(
      'jefatura',
      'Operaciones',
      expect.stringContaining('rendición de gastos'),
      'req-1',
      'requester-1'
    );
  });

  it('marks the request as approved when no steps are planned', async () => {
    await service.generateStepsForRequest('req-1', [], 'unknown-type', requester);

    expect(prisma.approvalStep.create).not.toHaveBeenCalled();
    expect(prisma.request.update).toHaveBeenCalledWith({ where: { id: 'req-1' }, data: { status: 'approved' } });
    expect(notifications.notifyApprovalPending).not.toHaveBeenCalled();
  });

  it('still opens the request when the escalation timer cannot be scheduled', async () => {
    queue.add.mockRejectedValueOnce(new Error('redis down'));

    await service.generateStepsForRequest('req-1', ['jefatura'], 'expense', requester);

    expect(notifications.notifyApprovalPending).toHaveBeenCalled();
    expect(prisma.request.update).toHaveBeenCalledWith({ where: { id: 'req-1' }, data: { status: 'pending' } });
  });
});
