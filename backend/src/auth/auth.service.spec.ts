import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

describe('AuthService', () => {
  let service: AuthService;
  let prisma: {
    user: { findUnique: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> };
  };

  const baseUser = {
    id: 'user-1',
    email: 'demo@empresa.com',
    role: 'jefatura',
    department: 'Operaciones',
    pinAttempts: 0,
    pinLockedUntil: null as Date | null,
  };

  beforeEach(async () => {
    prisma = {
      user: { findUnique: vi.fn(), update: vi.fn().mockResolvedValue({}) },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: { signAsync: vi.fn().mockResolvedValue('signed-token') } },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('rejects an incorrect PIN and increments the attempt counter', async () => {
    const pinHash = await bcrypt.hash('123456', 4);
    prisma.user.findUnique.mockResolvedValue({ ...baseUser, pinHash });

    await expect(service.verifyPin('user-1', '000000')).rejects.toThrow(UnauthorizedException);

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { pinAttempts: 1, pinLockedUntil: null },
    });
  });

  it('locks the account after 5 failed attempts', async () => {
    const pinHash = await bcrypt.hash('123456', 4);
    prisma.user.findUnique.mockResolvedValue({ ...baseUser, pinAttempts: 4, pinHash });

    await expect(service.verifyPin('user-1', '000000')).rejects.toThrow('Demasiados intentos fallidos');

    const call = prisma.user.update.mock.calls[0][0];
    expect(call.data.pinAttempts).toBe(0);
    expect(call.data.pinLockedUntil).toBeInstanceOf(Date);
  });

  it('rejects login while the account is locked, even with the correct PIN', async () => {
    const pinHash = await bcrypt.hash('123456', 4);
    prisma.user.findUnique.mockResolvedValue({
      ...baseUser,
      pinHash,
      pinLockedUntil: new Date(Date.now() + 60_000),
    });

    await expect(service.login('demo@empresa.com', '123456')).rejects.toThrow('bloqueado');
  });

  it('logs in successfully and resets attempt counters on a correct PIN', async () => {
    const pinHash = await bcrypt.hash('123456', 4);
    prisma.user.findUnique.mockResolvedValue({ ...baseUser, pinAttempts: 2, pinHash, name: 'Demo' });

    const result = await service.login('demo@empresa.com', '123456');

    expect(result.accessToken).toBe('signed-token');
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { pinAttempts: 0, pinLockedUntil: null },
    });
  });
});
