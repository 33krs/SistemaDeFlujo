import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service.js';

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

    if (user.pinLockedUntil && user.pinLockedUntil > new Date()) {
      const minutesLeft = Math.ceil((user.pinLockedUntil.getTime() - Date.now()) / 60000);
      throw new UnauthorizedException(`PIN bloqueado temporalmente. Inténtalo en ${minutesLeft} min.`);
    }

    const isValid = await bcrypt.compare(pin, user.pinHash);

    if (!isValid) {
      const attempts = user.pinAttempts + 1;
      const lockedOut = attempts >= MAX_PIN_ATTEMPTS;
      await this.prisma.user.update({
        where: { id: userId },
        data: {
          pinAttempts: lockedOut ? 0 : attempts,
          pinLockedUntil: lockedOut ? new Date(Date.now() + LOCKOUT_MS) : null,
        },
      });
      throw new UnauthorizedException(
        lockedOut ? 'Demasiados intentos fallidos. PIN bloqueado por 15 minutos.' : 'PIN incorrecto'
      );
    }

    if (user.pinAttempts > 0 || user.pinLockedUntil) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { pinAttempts: 0, pinLockedUntil: null },
      });
    }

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
