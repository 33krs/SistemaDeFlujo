import { Test, TestingModule } from '@nestjs/testing';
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
  };
  let queue: { add: ReturnType<typeof vi.fn> };
  let notifications: { notifyApprovalPending: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    prisma = {
      approvalRule: { findMany: vi.fn().mockResolvedValue([]) },
      approvalStep: { create: vi.fn().mockImplementation(({ data }) => Promise.resolve({ id: `step-${data.stepOrder}`, ...data })) },
      request: { update: vi.fn().mockResolvedValue({}) },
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

  it('only applies rules that match the request type', async () => {
    // Prisma itself filters by `type` server-side; a vacation-only rule would never be
    // returned for an expense request, so the mock reflects that (empty result).
    prisma.approvalRule.findMany.mockResolvedValue([]);

    await service.generateStepsForRequest('req-1', { amount: 999 }, 'expense', 'Operaciones');

    expect(prisma.approvalRule.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { isActive: true, type: 'expense' } })
    );
    // Only the base 'jefatura' step for expense should be created; the vacation-only
    // rule must not add 'gerencia' even though its condition would otherwise match.
    expect(prisma.approvalStep.create).toHaveBeenCalledTimes(1);
    expect(prisma.approvalStep.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ approverRole: 'jefatura' }) })
    );
  });

  it('adds an extra step when a matching rule condition is met', async () => {
    prisma.approvalRule.findMany.mockResolvedValue([
      { id: 1, type: 'expense', condition: { field: 'amount', operator: '>', value: 50000 }, actions: { addStep: 'gerencia' }, priority: 1, isActive: true, name: 'x' },
    ]);

    await service.generateStepsForRequest('req-1', { amount: 100000 }, 'expense', 'Operaciones');

    expect(prisma.approvalStep.create).toHaveBeenCalledTimes(2);
    expect(queue.add).toHaveBeenCalledWith(
      'check-timeout',
      { stepId: 'step-1' },
      expect.objectContaining({ jobId: 'step-1' })
    );
  });

  it('marks the request as approved when no steps are generated', async () => {
    await service.generateStepsForRequest('req-1', {}, 'unknown-type', 'Operaciones');

    expect(prisma.approvalStep.create).not.toHaveBeenCalled();
    expect(prisma.request.update).toHaveBeenCalledWith({
      where: { id: 'req-1' },
      data: { status: 'approved' },
    });
    expect(notifications.notifyApprovalPending).not.toHaveBeenCalled();
  });

  it('notifies eligible approvers for the first step, scoped to the requester department', async () => {
    await service.generateStepsForRequest('req-1', { amount: 999 }, 'expense', 'Finanzas');

    expect(notifications.notifyApprovalPending).toHaveBeenCalledWith(
      'jefatura',
      'Finanzas',
      expect.stringContaining('rendición de gastos'),
      'req-1'
    );
  });
});
