import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service.js';

export interface JwtPayload {
  sub: string;
  role: string;
  department: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private prisma: PrismaService
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(payload: JwtPayload) {
    // Without an identity, a `where: { requesterId: undefined }` filter would match every row.
    if (!payload.sub || !payload.role) throw new UnauthorizedException();
    // Tokens can outlive their account, for example after the demo reset.
    const account = await this.prisma.user.findUnique({ where: { id: payload.sub }, select: { id: true } });
    if (!account) throw new UnauthorizedException();
    return { id: payload.sub, role: payload.role, department: payload.department };
  }
}
