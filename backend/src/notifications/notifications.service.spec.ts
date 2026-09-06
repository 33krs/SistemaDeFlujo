import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { NotificationsService } from './notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

describe('NotificationsService', () => {
  let service: NotificationsService;
  let prisma: {
    notification: {
      create: ReturnType<typeof vi.fn>;
      createMany: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
    };
    user: { findMany: ReturnType<typeof vi.fn> };
  };

  beforeEach(async () => {
    prisma = {
      notification: {
        create: vi.fn().mockResolvedValue({}),
        createMany: vi.fn().mockResolvedValue({}),
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0),
        findUnique: vi.fn(),
        update: vi.fn().mockResolvedValue({}),
        updateMany: vi.fn().mockResolvedValue({}),
      },
      user: { findMany: vi.fn().mockResolvedValue([]) },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [NotificationsService, { provide: PrismaService, useValue: prisma }],
    }).compile();

    service = module.get<NotificationsService>(NotificationsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('notifyUsers is a no-op for an empty list (never calls createMany with nothing)', async () => {
    await service.notifyUsers([], 'approval_pending', 'msg');
    expect(prisma.notification.createMany).not.toHaveBeenCalled();
  });

  it('notifyUsers creates one row per user', async () => {
    await service.notifyUsers(['u1', 'u2'], 'approval_pending', 'msg', 'req-1');

    expect(prisma.notification.createMany).toHaveBeenCalledWith({
      data: [
        { userId: 'u1', type: 'approval_pending', message: 'msg', requestId: 'req-1' },
        { userId: 'u2', type: 'approval_pending', message: 'msg', requestId: 'req-1' },
      ],
    });
  });

  it('notifyApprovalPending scopes jefatura to the requester department', async () => {
    prisma.user.findMany.mockResolvedValue([{ id: 'u1' }]);

    await service.notifyApprovalPending('jefatura', 'Finanzas', 'msg', 'req-1');

    expect(prisma.user.findMany).toHaveBeenCalledWith({ where: { role: 'jefatura', department: 'Finanzas' } });
    expect(prisma.notification.createMany).toHaveBeenCalledWith({
      data: [{ userId: 'u1', type: 'approval_pending', message: 'msg', requestId: 'req-1' }],
    });
  });

  it('notifyApprovalPending does not scope company-wide roles by department', async () => {
    await service.notifyApprovalPending('gerencia', 'Finanzas', 'msg', 'req-1');

    expect(prisma.user.findMany).toHaveBeenCalledWith({ where: { role: 'gerencia' } });
  });

  it('markRead rejects marking a notification that belongs to a different user', async () => {
    prisma.notification.findUnique.mockResolvedValue({ id: 'n1', userId: 'someone-else' });

    await expect(service.markRead('user-1', 'n1')).rejects.toThrow(ForbiddenException);
    expect(prisma.notification.update).not.toHaveBeenCalled();
  });

  it('markRead throws when the notification does not exist', async () => {
    prisma.notification.findUnique.mockResolvedValue(null);

    await expect(service.markRead('user-1', 'missing')).rejects.toThrow(NotFoundException);
  });

  it('markRead succeeds for the owning user', async () => {
    prisma.notification.findUnique.mockResolvedValue({ id: 'n1', userId: 'user-1' });

    const result = await service.markRead('user-1', 'n1');

    expect(result).toEqual({ success: true });
    expect(prisma.notification.update).toHaveBeenCalledWith({ where: { id: 'n1' }, data: { read: true } });
  });
});
