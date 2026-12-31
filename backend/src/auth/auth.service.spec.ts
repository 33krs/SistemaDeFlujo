import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

describe('AuthService', () => {
  let service: AuthService;
  let prisma: {
    user: { findUnique: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn>; updateMany: ReturnType<typeof vi.fn> };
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
      user: {
        findUnique: vi.fn(),
        update: vi.fn().mockResolvedValue({ pinAttempts: 1 }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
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

  it('rejects an incorrect PIN and counts the attempt atomically', async () => {
    const pinHash = await bcrypt.hash('123456', 4);
    prisma.user.findUnique.mockResolvedValue({ ...baseUser, pinHash });

    await expect(service.verifyPin('user-1', '000000')).rejects.toThrow('PIN incorrecto');
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { pinAttempts: { increment: 1 } },
    });
    expect(prisma.user.updateMany).not.toHaveBeenCalled();
  });

  it('locks the account on the fifth failed attempt', async () => {
    const pinHash = await bcrypt.hash('123456', 4);
    prisma.user.findUnique.mockResolvedValue({ ...baseUser, pinAttempts: 4, pinHash });
    prisma.user.update.mockResolvedValue({ pinAttempts: 5 });

    await expect(service.verifyPin('user-1', '000000')).rejects.toThrow('Demasiados intentos fallidos');
    expect(prisma.user.updateMany.mock.calls[0][0].data.pinLockedUntil).toBeInstanceOf(Date);
  });

  it('refuses even the correct PIN past the limit', async () => {
    const pinHash = await bcrypt.hash('123456', 4);
    prisma.user.findUnique.mockResolvedValue({ ...baseUser, pinHash });
    prisma.user.update.mockResolvedValue({ pinAttempts: 6 });

    await expect(service.verifyPin('user-1', '123456')).rejects.toThrow('Demasiados intentos fallidos');
  });

  it('never locks a demo account', async () => {
    vi.stubEnv('DEMO_MODE', 'true');
    const pinHash = await bcrypt.hash('123456', 4);
    prisma.user.findUnique.mockResolvedValue({ ...baseUser, pinHash, pinLockedUntil: new Date(Date.now() + 60_000) });

    await expect(service.verifyPin('user-1', '000000')).rejects.toThrow('PIN incorrecto');
    await expect(service.verifyPin('user-1', '123456')).resolves.toMatchObject({ id: 'user-1' });
    expect(prisma.user.update).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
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

  it('starts a new round once the lock has expired', async () => {
    const pinHash = await bcrypt.hash('123456', 4);
    const pinLockedUntil = new Date(Date.now() - 1000);
    prisma.user.findUnique.mockResolvedValue({ ...baseUser, pinAttempts: 5, pinHash, pinLockedUntil });

    await expect(service.verifyPin('user-1', '123456')).resolves.toMatchObject({ id: 'user-1' });
    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: 'user-1', pinLockedUntil },
      data: { pinAttempts: 0, pinLockedUntil: null },
    });
  });
});
