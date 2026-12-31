import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { isDemoMode } from '../demo/demo-mode.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @HttpCode(200)
  // Demo visitors switch between accounts often; each account still locks after 5 wrong PINs.
  @Throttle({ default: { limit: () => (isDemoMode() ? 30 : 5), ttl: 60_000 } })
  async login(@Body() dto: LoginDto) {
    return this.authService.login(dto.email, dto.pin);
  }
}
