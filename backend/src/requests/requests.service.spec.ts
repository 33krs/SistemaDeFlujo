import { Test, TestingModule } from '@nestjs/testing';
import { RequestsService } from './requests.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { WorkflowService } from '../workflow/workflow.service.js';

describe('RequestsService', () => {
  let service: RequestsService;
  let prisma: {
    request: {
      create: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
      groupBy: ReturnType<typeof vi.fn>;
    };
  };
  let workflow: { planSteps: ReturnType<typeof vi.fn>; generateStepsForRequest: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    prisma = {
      request: {
        create: vi.fn().mockResolvedValue({ id: 'req-1' }),
        findUnique: vi.fn().mockResolvedValue({ id: 'req-1', steps: [] }),
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0),
        groupBy: vi.fn().mockResolvedValue([]),
      },
    };
    workflow = {
      planSteps: vi.fn().mockResolvedValue(['jefatura']),
      generateStepsForRequest: vi.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RequestsService,
        { provide: PrismaService, useValue: prisma },
        { provide: WorkflowService, useValue: workflow },
      ],
    }).compile();

    service = module.get<RequestsService>(RequestsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('creates the request as a draft using the authenticated user as requester, then runs the workflow engine', async () => {
    await service.createRequest({ amount: 1000 }, 'expense', 'user-1', 'Operaciones');

    expect(prisma.request.create).toHaveBeenCalledWith({
      data: { type: 'expense', requesterId: 'user-1', status: 'draft', data: { amount: 1000 } },
    });
    expect(workflow.generateStepsForRequest).toHaveBeenCalledWith('req-1', ['jefatura'], 'expense', {
      id: 'user-1',
      department: 'Operaciones',
    });
  });

  it('derives the day count of a vacation from its dates', async () => {
    await service.createRequest(
      { startDate: '2027-01-04', endDate: '2027-01-12', days: 30 },
      'vacation',
      'user-1',
      'Operaciones'
    );

    expect(prisma.request.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ data: { startDate: '2027-01-04', endDate: '2027-01-12', days: 7 } }),
    });
  });

  it('stores nothing when the request cannot be planned', async () => {
    workflow.planSteps.mockRejectedValue(new Error('no approver'));

    await expect(service.createRequest({ amount: 1 }, 'expense', 'user-1', 'Operaciones')).rejects.toThrow('no approver');
    expect(prisma.request.create).not.toHaveBeenCalled();
  });

  it('scopes getRequestsForUser to the given requester and paginates', async () => {
    prisma.request.findMany.mockResolvedValue([{ id: 'req-1' }]);
    prisma.request.count.mockResolvedValue(1);

    const result = await service.getRequestsForUser('user-1', 0, 20);

    expect(prisma.request.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { requesterId: 'user-1' }, skip: 0, take: 20 })
    );
    expect(prisma.request.count).toHaveBeenCalledWith({ where: { requesterId: 'user-1' } });
    expect(result).toEqual({ items: [{ id: 'req-1' }], total: 1, skip: 0, take: 20 });
  });

  it('paginates getRequests without filtering company-wide roles', async () => {
    await service.getRequests({ id: 'user-1', role: 'gerencia', department: 'x' }, 20, 20);

    expect(prisma.request.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {}, skip: 20, take: 20 }));
    expect(prisma.request.count).toHaveBeenCalledWith({ where: {} });
  });

  it('getStats aggregates counts by status independently of the list pagination', async () => {
    prisma.request.groupBy.mockResolvedValue([
      { status: 'pending', _count: 3 },
      { status: 'approved', _count: 5 },
    ]);

    const stats = await service.getStats({ id: 'user-1', role: 'gerencia', department: 'x' });

    expect(stats).toEqual({ total: 8, byStatus: { pending: 3, approved: 5 } });
  });
});
