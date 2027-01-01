import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { isDemoMode } from './demo-mode.js';

/** Visitors share the demo accounts, so nobody may change them or add new ones. */
@Injectable()
export class DemoReadOnlyGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const { method } = context.switchToHttp().getRequest<{ method: string }>();
    if (isDemoMode() && method !== 'GET') {
      throw new ForbiddenException('La gestión de usuarios está desactivada en la demo');
    }
    return true;
  }
}
