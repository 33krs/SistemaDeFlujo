import { Test, TestingModule } from '@nestjs/testing';
import { EscalationProcessor } from './escalation.processor.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { NotificationsService } from '../../notifications/notifications.service.js';

describe('EscalationProcessor', () => {
  let processor: EscalationProcessor;
  let prisma: {
    approvalStep: { findUnique: ReturnType<typeof vi.fn>; updateMany: ReturnType<typeof vi.fn> };
    request: { update: ReturnType<typeof vi.fn> };
    user: { findMany: ReturnType<typeof vi.fn> };
    $transaction: ReturnType<typeof vi.fn>;
  };
  let notifications: { notifyUser: ReturnType<typeof vi.fn>; notifyUsers: ReturnType<typeof vi.fn> };

  const pendingStep = {
    id: 'step-1',
    requestId: 'req-1',
    status: 'pending',
    approverRole: 'jefatura',
    request: { requesterId: 'requester-1', requester: { name: 'Ana' } },
  };

  beforeEach(async () => {
    prisma = {
      approvalStep: { findUnique: vi.fn(), updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      request: { update: vi.fn().mockResolvedValue({}) },
      user: { findMany: vi.fn().mockResolvedValue([{ id: 'gerencia-1' }, { id: 'gerencia-2' }]) },
      $transaction: vi.fn().mockImplementation((work) => work(prisma)),
    };
    notifications = { notifyUser: vi.fn().mockResolvedValue(undefined), notifyUsers: vi.fn().mockResolvedValue(undefined) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EscalationProcessor,
        { provide: PrismaService, useValue: prisma },
        { provide: NotificationsService, useValue: notifications },
      ],
    }).compile();

    processor = module.get<EscalationProcessor>(EscalationProcessor);
  });

  it('should be defined', () => {
    expect(processor).toBeDefined();
  });

  it('escalates a step that is still pending after the timeout', async () => {
    prisma.approvalStep.findUnique.mockResolvedValue(pendingStep);

    await processor.process({ name: 'check-timeout', data: { stepId: 'step-1' } } as any);

    expect(prisma.approvalStep.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'step-1', status: 'pending' }, data: expect.objectContaining({ status: 'escalated' }) })
    );
    expect(prisma.request.update).toHaveBeenCalledWith({
      where: { id: 'req-1' },
      data: { status: 'escalated' },
    });
  });

  it('does nothing else when a signature lands while escalating', async () => {
    prisma.approvalStep.findUnique.mockResolvedValue(pendingStep);
    prisma.approvalStep.updateMany.mockResolvedValue({ count: 0 });

    await processor.process({ name: 'check-timeout', data: { stepId: 'step-1' } } as any);

    expect(prisma.request.update).not.toHaveBeenCalled();
    expect(prisma.user.findMany).not.toHaveBeenCalled();
  });

  it('notifies the requester and the fallback (gerencia) role', async () => {
    prisma.approvalStep.findUnique.mockResolvedValue(pendingStep);

    await processor.process({ name: 'check-timeout', data: { stepId: 'step-1' } } as any);

    expect(notifications.notifyUser).toHaveBeenCalledWith('requester-1', 'request_escalated', expect.any(String), 'req-1');
    expect(prisma.user.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { role: 'gerencia' } }));
    expect(notifications.notifyUsers).toHaveBeenCalledWith(
      ['gerencia-1', 'gerencia-2'],
      'request_escalated',
      expect.any(String),
      'req-1'
    );
  });

  it('does nothing if the step was already resolved before the job fired', async () => {
    prisma.approvalStep.findUnique.mockResolvedValue({ id: 'step-1', requestId: 'req-1', status: 'approved' });

    await processor.process({ name: 'check-timeout', data: { stepId: 'step-1' } } as any);

    expect(prisma.approvalStep.updateMany).not.toHaveBeenCalled();
    expect(prisma.request.update).not.toHaveBeenCalled();
    expect(notifications.notifyUser).not.toHaveBeenCalled();
  });

  it('ignores jobs it does not recognize', async () => {
    await processor.process({ name: 'unrelated-job', data: {} } as any);

    expect(prisma.approvalStep.findUnique).not.toHaveBeenCalled();
  });
});
