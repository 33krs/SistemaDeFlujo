import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { UsersService } from './users.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

describe('UsersService', () => {
  let service: UsersService;
  let prisma: {
    user: {
      findMany: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
    };
  };

  beforeEach(async () => {
    prisma = {
      user: {
        findMany: vi.fn().mockResolvedValue([]),
        create: vi.fn(),
        update: vi.fn().mockResolvedValue({}),
        findUnique: vi.fn().mockResolvedValue({ id: 'user-1' }),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [UsersService, { provide: PrismaService, useValue: prisma }],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('never selects pinHash when listing users', async () => {
    await service.listUsers();

    const call = prisma.user.findMany.mock.calls[0][0];
    expect(call.select.pinHash).toBeUndefined();
    expect(call.select).toEqual({ id: true, email: true, name: true, rut: true, department: true, role: true });
  });

  it('creates a user with a hashed pin, never storing the raw pin', async () => {
    prisma.user.create.mockResolvedValue({ id: 'user-1', email: 'a@b.com' });

    await service.createUser({
      email: 'a@b.com',
      name: 'Ana',
      department: 'Finanzas',
      role: 'finanzas',
      pin: '123456',
    });

    const call = prisma.user.create.mock.calls[0][0];
    expect(call.data.pinHash).not.toBe('123456');
    expect(call.data.pinHash).toMatch(/^\$2[aby]\$/);
  });

  it('raises a friendly conflict error on a duplicate email', async () => {
    const { Prisma } = await import('@prisma/client');
    prisma.user.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('duplicate', { code: 'P2002', clientVersion: 'x' })
    );

    await expect(
      service.createUser({ email: 'a@b.com', name: 'Ana', department: 'Finanzas', role: 'finanzas', pin: '123456' })
    ).rejects.toThrow(ConflictException);
  });

  it('rejects updating a user that does not exist', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(service.updateUser('missing', { name: 'X' })).rejects.toThrow(NotFoundException);
  });

  it('resets the pin and clears any lockout state', async () => {
    await service.resetPin('user-1', '654321');

    const call = prisma.user.update.mock.calls[0][0];
    expect(call.where).toEqual({ id: 'user-1' });
    expect(call.data.pinHash).toMatch(/^\$2[aby]\$/);
    expect(call.data.pinAttempts).toBe(0);
    expect(call.data.pinLockedUntil).toBeNull();
  });
});
