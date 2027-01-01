import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service.js';
import { isDemoMode } from '../demo/demo-mode.js';

const MAX_PIN_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService
  ) {}

  /**
   * Valida el PIN de un usuario aplicando bloqueo temporal tras intentos fallidos.
   * Reutilizado tanto por el login como por la firma de aprobaciones.
   */
  async verifyPin(userId: string, pin: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('Credenciales inválidas');

    // Demo accounts publish their PIN: locking them would only let visitors shut each other out.
    if (isDemoMode()) {
      if (!(await bcrypt.compare(pin, user.pinHash))) throw new UnauthorizedException('PIN incorrecto');
      return user;
    }

    if (user.pinLockedUntil && user.pinLockedUntil > new Date()) {
      const minutesLeft = Math.ceil((user.pinLockedUntil.getTime() - Date.now()) / 60000);
      throw new UnauthorizedException(`PIN bloqueado temporalmente. Inténtalo en ${minutesLeft} min.`);
    }
    if (user.pinLockedUntil) {
      // An expired lock starts a new round. Conditional, so parallel requests reset it only once.
      await this.prisma.user.updateMany({
        where: { id: userId, pinLockedUntil: user.pinLockedUntil },
        data: { pinAttempts: 0, pinLockedUntil: null },
      });
    }

    // Count the attempt before comparing, so guesses sent in parallel cannot share one.
    const { pinAttempts } = await this.prisma.user.update({
      where: { id: userId },
      data: { pinAttempts: { increment: 1 } },
    });
    const overLimit = pinAttempts > MAX_PIN_ATTEMPTS;

    if (overLimit || !(await bcrypt.compare(pin, user.pinHash))) {
      if (pinAttempts < MAX_PIN_ATTEMPTS) throw new UnauthorizedException('PIN incorrecto');

      await this.prisma.user.updateMany({
        where: { id: userId, pinLockedUntil: null },
        data: { pinLockedUntil: new Date(Date.now() + LOCKOUT_MS) },
      });
      throw new UnauthorizedException('Demasiados intentos fallidos. PIN bloqueado por 15 minutos.');
    }

    await this.prisma.user.update({ where: { id: userId }, data: { pinAttempts: 0, pinLockedUntil: null } });
    return user;
  }

  async login(email: string, pin: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) throw new UnauthorizedException('Credenciales inválidas');

    await this.verifyPin(user.id, pin);

    const payload = { sub: user.id, role: user.role, department: user.department };
    return {
      accessToken: await this.jwt.signAsync(payload),
      user: { id: user.id, name: user.name, email: user.email, role: user.role, department: user.department },
    };
  }
}
