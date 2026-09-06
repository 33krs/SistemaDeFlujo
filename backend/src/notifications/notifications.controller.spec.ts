import { Test, TestingModule } from '@nestjs/testing';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsService } from './notifications.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';

describe('NotificationsController', () => {
  let controller: NotificationsController;
  let notificationsService: {
    listMine: ReturnType<typeof vi.fn>;
    unreadCount: ReturnType<typeof vi.fn>;
    markRead: ReturnType<typeof vi.fn>;
    markAllRead: ReturnType<typeof vi.fn>;
  };

  const user = { id: 'user-1', role: 'jefatura', department: 'Operaciones' };

  beforeEach(async () => {
    notificationsService = {
      listMine: vi.fn().mockResolvedValue([]),
      unreadCount: vi.fn().mockResolvedValue(3),
      markRead: vi.fn().mockResolvedValue({ success: true }),
      markAllRead: vi.fn().mockResolvedValue({ success: true }),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [NotificationsController],
      providers: [{ provide: NotificationsService, useValue: notificationsService }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<NotificationsController>(NotificationsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('scopes listMine to the authenticated user', async () => {
    await controller.listMine(user);
    expect(notificationsService.listMine).toHaveBeenCalledWith('user-1');
  });

  it('wraps unreadCount in a { count } object', async () => {
    const result = await controller.unreadCount(user);
    expect(result).toEqual({ count: 3 });
  });

  it('scopes markRead to the authenticated user, never trusting a client-supplied owner', async () => {
    await controller.markRead('n1', user);
    expect(notificationsService.markRead).toHaveBeenCalledWith('user-1', 'n1');
  });
});
