import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { SignaturesService } from './signatures.service.js';
import { SignDto } from './dto/sign.dto.js';
import { RejectDto } from './dto/reject.dto.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser, AuthUser } from '../auth/current-user.decorator.js';

@Controller('signatures')
@UseGuards(JwtAuthGuard)
export class SignaturesController {
  constructor(private readonly signaturesService: SignaturesService) {}

  @Post('sign')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async signApproval(@Body() dto: SignDto, @CurrentUser() user: AuthUser, @Req() req: any) {
    const ipAddress = req.ip || '127.0.0.1';
    return this.signaturesService.signApproval(user, dto.stepId, dto.pin, ipAddress);
  }

  @Post('reject')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async rejectApproval(@Body() dto: RejectDto, @CurrentUser() user: AuthUser, @Req() req: any) {
    const ipAddress = req.ip || '127.0.0.1';
    return this.signaturesService.rejectApproval(user, dto.stepId, dto.pin, dto.reason, ipAddress);
  }
}
