import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { DemoReadOnlyGuard } from './demo-read-only.guard.js';

const contextFor = (method: string) =>
  ({ switchToHttp: () => ({ getRequest: () => ({ method }) }) }) as unknown as ExecutionContext;

describe('DemoReadOnlyGuard', () => {
  const guard = new DemoReadOnlyGuard();

  afterEach(() => vi.unstubAllEnvs());

  it('allows changes outside demo mode', () => {
    vi.stubEnv('DEMO_MODE', '');

    expect(guard.canActivate(contextFor('POST'))).toBe(true);
  });

  it('allows only reads in demo mode', () => {
    vi.stubEnv('DEMO_MODE', 'true');

    expect(guard.canActivate(contextFor('GET'))).toBe(true);
    expect(() => guard.canActivate(contextFor('PATCH'))).toThrow(ForbiddenException);
  });
});
