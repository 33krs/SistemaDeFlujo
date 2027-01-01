import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service.js';
import { JwtStrategy } from './jwt.strategy.js';

describe('JwtStrategy', () => {
  const findUnique = vi.fn().mockResolvedValue({ id: 'u' });
  const strategy = new JwtStrategy(
    { getOrThrow: () => 'secret' } as unknown as ConfigService,
    { user: { findUnique } } as unknown as PrismaService
  );
  const payload = { sub: 'u', role: 'rrhh', department: 'HR' };

  it('maps a session payload to the current user', async () => {
    await expect(strategy.validate(payload)).resolves.toEqual({ id: 'u', role: 'rrhh', department: 'HR' });
  });

  it('rejects a payload without an identity', async () => {
    await expect(strategy.validate({ userId: 'u', stepId: 's' } as never)).rejects.toThrow(UnauthorizedException);
  });

  it('rejects an account that no longer exists', async () => {
    findUnique.mockResolvedValueOnce(null);

    await expect(strategy.validate(payload)).rejects.toThrow(UnauthorizedException);
  });
});
