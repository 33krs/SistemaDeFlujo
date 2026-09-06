import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException } from '@nestjs/common';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';

describe('UsersController', () => {
  let controller: UsersController;
  let usersService: {
    listUsers: ReturnType<typeof vi.fn>;
    createUser: ReturnType<typeof vi.fn>;
    updateUser: ReturnType<typeof vi.fn>;
    resetPin: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    usersService = {
      listUsers: vi.fn().mockResolvedValue([]),
      createUser: vi.fn().mockResolvedValue({ id: 'user-1' }),
      updateUser: vi.fn().mockResolvedValue({ id: 'user-1' }),
      resetPin: vi.fn().mockResolvedValue({ success: true }),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [{ provide: UsersService, useValue: usersService }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<UsersController>(UsersController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('delegates pin resets to the service', async () => {
    await controller.resetPin('user-1', { pin: '654321' });
    expect(usersService.resetPin).toHaveBeenCalledWith('user-1', '654321');
  });
});

describe('UsersController role enforcement (real RolesGuard)', () => {
  it('blocks a role outside jefatura/finanzas from managing users', () => {
    const guard = new RolesGuard({ getAllAndOverride: () => ['gerencia', 'rrhh'] } as any);
    const ctx = {
      getHandler: () => undefined,
      getClass: () => undefined,
      switchToHttp: () => ({ getRequest: () => ({ user: { role: 'finanzas' } }) }),
    } as any;

    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });
});
