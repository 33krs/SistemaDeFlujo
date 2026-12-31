import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtStrategy } from './jwt.strategy.js';

describe('JwtStrategy', () => {
  const strategy = new JwtStrategy({ getOrThrow: () => 'secret' } as unknown as ConfigService);

  it('maps a session payload to the current user', () => {
    expect(strategy.validate({ sub: 'u', role: 'rrhh', department: 'HR' })).toEqual({
      id: 'u',
      role: 'rrhh',
      department: 'HR',
    });
  });

  it('rejects a payload without an identity', () => {
    expect(() => strategy.validate({ userId: 'u', stepId: 's' } as never)).toThrow(UnauthorizedException);
  });
});
