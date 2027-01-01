import { Test, TestingModule } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bullmq';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { SignaturesService } from './signatures.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthService } from '../auth/auth.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';

describe('SignaturesService', () => {
  let service: SignaturesService;
  let prisma: {
    approvalStep: {
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
    };
    signature: { create: ReturnType<typeof vi.fn> };
    request: { update: ReturnType<typeof vi.fn> };
    $transaction: ReturnType<typeof vi.fn>;
  };
  let authService: { verifyPin: ReturnType<typeof vi.fn> };
  let queue: { add: ReturnType<typeof vi.fn>; remove: ReturnType<typeof vi.fn> };
  let notifications: { notifyApprovalPending: ReturnType<typeof vi.fn>; notifyUser: ReturnType<typeof vi.fn> };

  const requesterInOperaciones = { id: 'requester-1', department: 'Operaciones', name: 'Ana' };

  const pendingStep = {
    id: 'step-1',
    requestId: 'req-1',
    stepOrder: 1,
    approverRole: 'jefatura',
    assignedTo: null as string | null,
    status: 'pending',
    request: { type: 'expense', requesterId: 'requester-1', requester: requesterInOperaciones },
  };

  beforeEach(async () => {
    prisma = {
      approvalStep: {
        findUnique: vi.fn().mockResolvedValue(pendingStep),
        update: vi.fn().mockResolvedValue({}),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findFirst: vi.fn().mockResolvedValue(null),
      },
      signature: { create: vi.fn().mockResolvedValue({}) },
      request: { update: vi.fn().mockResolvedValue({}) },
      $transaction: vi.fn().mockImplementation((work) => work(prisma)),
    };
    authService = { verifyPin: vi.fn().mockResolvedValue({ id: 'user-1' }) };
    queue = { add: vi.fn().mockResolvedValue({}), remove: vi.fn().mockResolvedValue({}) };
    notifications = { notifyApprovalPending: vi.fn().mockResolvedValue(undefined), notifyUser: vi.fn().mockResolvedValue(undefined) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SignaturesService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuthService, useValue: authService },
        { provide: JwtService, useValue: { signAsync: vi.fn().mockResolvedValue('token') } },
        { provide: ConfigService, useValue: { getOrThrow: () => 'secret' } },
        { provide: NotificationsService, useValue: notifications },
        { provide: getQueueToken('escalations'), useValue: queue },
      ],
    }).compile();

    service = module.get<SignaturesService>(SignaturesService);
  });

  const jefaturaSameDept = { id: 'user-1', role: 'jefatura', department: 'Operaciones' };
  const jefaturaOtherDept = { id: 'user-2', role: 'jefatura', department: 'Finanzas' };
  const gerenciaAnyDept = { id: 'user-3', role: 'gerencia', department: 'Finanzas' };

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('rejects signing a step whose required role does not match the signer', async () => {
    await expect(
      service.signApproval({ id: 'user-1', role: 'finanzas', department: 'x' }, 'step-1', '123456', '127.0.0.1')
    ).rejects.toThrow(ForbiddenException);
  });

  it('blocks a jefatura from a different department from approving (department-scoped role)', async () => {
    await expect(service.signApproval(jefaturaOtherDept, 'step-1', '123456', '127.0.0.1')).rejects.toThrow(
      ForbiddenException
    );
  });

  it('allows a jefatura from the same department to approve', async () => {
    const result = await service.signApproval(jefaturaSameDept, 'step-1', '123456', '127.0.0.1');
    expect(result).toEqual({ success: true });
  });

  it('allows a company-wide role (gerencia) to approve regardless of department', async () => {
    prisma.approvalStep.findUnique.mockResolvedValue({ ...pendingStep, approverRole: 'gerencia' });
    const result = await service.signApproval(gerenciaAnyDept, 'step-1', '123456', '127.0.0.1');
    expect(result).toEqual({ success: true });
  });

  it('rejects signing when the step is assigned to a different user', async () => {
    prisma.approvalStep.findUnique.mockResolvedValue({ ...pendingStep, assignedTo: 'someone-else' });
    await expect(service.signApproval(jefaturaSameDept, 'step-1', '123456', '127.0.0.1')).rejects.toThrow(
      ForbiddenException
    );
  });

  it('rejects signing a step that is not pending', async () => {
    prisma.approvalStep.findUnique.mockResolvedValue({ ...pendingStep, status: 'approved' });
    await expect(service.signApproval(jefaturaSameDept, 'step-1', '123456', '127.0.0.1')).rejects.toThrow(
      BadRequestException
    );
  });

  it('approves the step, cancels its escalation job, and closes the request when it was the last step', async () => {
    const result = await service.signApproval(jefaturaSameDept, 'step-1', '123456', '127.0.0.1');

    expect(result).toEqual({ success: true });
    expect(prisma.approvalStep.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'step-1', status: 'pending' },
        data: expect.objectContaining({ status: 'approved' }),
      })
    );
    expect(queue.remove).toHaveBeenCalledWith('step-1');
    expect(prisma.request.update).toHaveBeenCalledWith({ where: { id: 'req-1' }, data: { status: 'approved' } });
    expect(notifications.notifyUser).toHaveBeenCalledWith('requester-1', 'request_approved', expect.any(String), 'req-1');
  });

  it('activates the next step, schedules its escalation, and notifies the next approvers when more steps remain', async () => {
    prisma.approvalStep.findFirst.mockResolvedValue({ id: 'step-2', stepOrder: 2, approverRole: 'gerencia' });

    await service.signApproval(jefaturaSameDept, 'step-1', '123456', '127.0.0.1');

    expect(prisma.approvalStep.update).toHaveBeenCalledWith({ where: { id: 'step-2' }, data: { status: 'pending' } });
    expect(queue.add).toHaveBeenCalledWith('check-timeout', { stepId: 'step-2' }, expect.objectContaining({ jobId: 'step-2' }));
    expect(prisma.request.update).toHaveBeenCalledWith({ where: { id: 'req-1' }, data: { status: 'pending' } });
    expect(notifications.notifyApprovalPending).toHaveBeenCalledWith('gerencia', 'Operaciones', expect.any(String), 'req-1', 'requester-1');
    expect(notifications.notifyUser).not.toHaveBeenCalled();
  });

  it('refuses to record a signature when another one claimed the step first', async () => {
    prisma.approvalStep.updateMany.mockResolvedValue({ count: 0 });

    await expect(service.signApproval(jefaturaSameDept, 'step-1', '123456', '127.0.0.1')).rejects.toThrow(
      BadRequestException
    );
    expect(prisma.signature.create).not.toHaveBeenCalled();
    expect(queue.remove).not.toHaveBeenCalled();
  });

  it('never lets the requester sign their own request', async () => {
    await expect(
      service.signApproval({ ...jefaturaSameDept, id: 'requester-1' }, 'step-1', '123456', '127.0.0.1')
    ).rejects.toThrow(ForbiddenException);
  });

  describe('rejectApproval', () => {
    it('requires a reason to be provided via the DTO layer, but at the service level records it and closes the request', async () => {
      const result = await service.rejectApproval(jefaturaSameDept, 'step-1', '123456', 'Falta boleta de respaldo', '127.0.0.1');

      expect(result).toEqual({ success: true });
      expect(prisma.signature.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ action: 'reject', reason: 'Falta boleta de respaldo' }) })
      );
      expect(prisma.approvalStep.updateMany).toHaveBeenCalledWith({
        where: { id: 'step-1', status: 'pending' },
        data: expect.objectContaining({ status: 'rejected', comments: 'Falta boleta de respaldo' }),
      });
      expect(prisma.request.update).toHaveBeenCalledWith({ where: { id: 'req-1' }, data: { status: 'rejected' } });
      expect(notifications.notifyUser).toHaveBeenCalledWith(
        'requester-1',
        'request_rejected',
        expect.stringContaining('Falta boleta de respaldo'),
        'req-1'
      );
    });

    it('cancels the pending escalation job and skips downstream steps that had not started yet', async () => {
      await service.rejectApproval(jefaturaSameDept, 'step-1', '123456', 'Monto excesivo', '127.0.0.1');

      expect(queue.remove).toHaveBeenCalledWith('step-1');
      expect(prisma.approvalStep.updateMany).toHaveBeenCalledWith({
        where: { requestId: 'req-1', stepOrder: { gt: 1 }, status: 'waiting' },
        data: { status: 'skipped' },
      });
    });

    it('still enforces department scoping on rejection', async () => {
      await expect(
        service.rejectApproval(jefaturaOtherDept, 'step-1', '123456', 'Monto excesivo', '127.0.0.1')
      ).rejects.toThrow(ForbiddenException);
    });
  });

  it('reports success when the queue fails after the signature is saved', async () => {
    prisma.approvalStep.findFirst.mockResolvedValue({ id: 'step-2', approverRole: 'gerencia' });
    queue.add.mockRejectedValueOnce(new Error('redis down'));

    await expect(service.signApproval(jefaturaSameDept, 'step-1', '123456', '127.0.0.1')).resolves.toEqual({
      success: true,
    });
    expect(notifications.notifyApprovalPending).toHaveBeenCalled();
  });
});
