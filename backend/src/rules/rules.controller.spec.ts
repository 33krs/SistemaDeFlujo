import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException } from '@nestjs/common';
import { RulesController } from './rules.controller.js';
import { RulesService } from './rules.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';

describe('RulesController', () => {
  let controller: RulesController;
  let rulesService: { getRules: ReturnType<typeof vi.fn>; createRule: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    rulesService = { getRules: vi.fn().mockResolvedValue([]), createRule: vi.fn().mockResolvedValue({ id: 1 }) };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [RulesController],
      providers: [{ provide: RulesService, useValue: rulesService }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<RulesController>(RulesController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('delegates rule creation to the service', async () => {
    const dto = {
      name: 'Test',
      type: 'expense',
      priority: 1,
      condition: { field: 'amount', operator: '>', value: 1 },
      actions: { addStep: 'gerencia' },
    };

    await controller.createRule(dto as any);

    expect(rulesService.createRule).toHaveBeenCalledWith(dto);
  });
});

describe('RulesGuard enforcement (real RolesGuard)', () => {
  it('blocks a non-privileged role from creating rules', () => {
    const guard = new RolesGuard({
      getAllAndOverride: () => ['gerencia', 'rrhh'],
    } as any);

    const ctx = {
      getHandler: () => undefined,
      getClass: () => undefined,
      switchToHttp: () => ({ getRequest: () => ({ user: { role: 'jefatura' } }) }),
    } as any;

    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });
});
