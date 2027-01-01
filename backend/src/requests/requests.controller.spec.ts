import { Test, TestingModule } from '@nestjs/testing';
import { RequestsController } from './requests.controller.js';
import { RequestsService } from './requests.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';

describe('RequestsController', () => {
  let controller: RequestsController;
  let requestsService: {
    getRequests: ReturnType<typeof vi.fn>;
    getRequestsForUser: ReturnType<typeof vi.fn>;
    createRequest: ReturnType<typeof vi.fn>;
    getStats: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    requestsService = {
      getRequests: vi.fn().mockResolvedValue([]),
      getRequestsForUser: vi.fn().mockResolvedValue([]),
      createRequest: vi.fn().mockResolvedValue({ id: 'req-1' }),
      getStats: vi.fn().mockResolvedValue({ total: 0, byStatus: {} }),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [RequestsController],
      providers: [{ provide: RequestsService, useValue: requestsService }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<RequestsController>(RequestsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('creates a request using the authenticated user, not a client-supplied id', async () => {
    const user = { id: 'user-1', role: 'jefatura', department: 'Operaciones' };
    await controller.createRequest({ type: 'expense', data: { amount: 100 } } as any, user);

    expect(requestsService.createRequest).toHaveBeenCalledWith({ amount: 100 }, 'expense', 'user-1', 'Operaciones');
  });

  it('scopes "mine" to the authenticated user and applies default pagination', async () => {
    const user = { id: 'user-1', role: 'jefatura', department: 'Operaciones' };
    await controller.getMyRequests(user, {});

    expect(requestsService.getRequestsForUser).toHaveBeenCalledWith('user-1', 0, 20);
  });

  it('passes through explicit pagination params', async () => {
    const admin = { id: 'user-1', role: 'gerencia', department: 'x' };
    await controller.getRequests(admin, { skip: 40, take: 10 });

    expect(requestsService.getRequests).toHaveBeenCalledWith(admin, 40, 10);
  });
});
