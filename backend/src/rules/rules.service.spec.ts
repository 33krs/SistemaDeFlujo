import { Test, TestingModule } from '@nestjs/testing';
import { RulesService } from './rules.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

describe('RulesService', () => {
  let service: RulesService;
  let prisma: {
    approvalRule: { create: ReturnType<typeof vi.fn>; findMany: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> };
  };

  beforeEach(async () => {
    prisma = {
      approvalRule: {
        create: vi.fn().mockResolvedValue({ id: 1 }),
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn().mockResolvedValue({ id: 1 }),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [RulesService, { provide: PrismaService, useValue: prisma }],
    }).compile();

    service = module.get<RulesService>(RulesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('creates a rule scoped to a request type', async () => {
    const dto = {
      name: 'Gerencia sobre 50000',
      type: 'expense',
      priority: 1,
      condition: { field: 'amount', operator: '>', value: 50000 },
      actions: { addStep: 'gerencia' },
    };

    await service.createRule(dto as any);

    expect(prisma.approvalRule.create).toHaveBeenCalledWith({ data: dto });
  });

  it('lists rules ordered by priority', async () => {
    await service.getRules();

    expect(prisma.approvalRule.findMany).toHaveBeenCalledWith({ orderBy: { priority: 'asc' } });
  });
});
