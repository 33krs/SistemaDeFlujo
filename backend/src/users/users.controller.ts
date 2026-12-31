import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { UsersService } from './users.service.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { ResetPinDto } from './dto/reset-pin.dto.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { DemoReadOnlyGuard } from '../demo/demo-read-only.guard.js';

const USER_ADMIN_ROLES = ['gerencia', 'rrhh'];

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard, DemoReadOnlyGuard)
@Roles(...USER_ADMIN_ROLES)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  async listUsers() {
    return this.usersService.listUsers();
  }

  @Post()
  async createUser(@Body() dto: CreateUserDto) {
    return this.usersService.createUser(dto);
  }

  @Patch(':id')
  async updateUser(@Param('id') id: string, @Body() dto: UpdateUserDto) {
    return this.usersService.updateUser(id, dto);
  }

  @Patch(':id/reset-pin')
  async resetPin(@Param('id') id: string, @Body() dto: ResetPinDto) {
    return this.usersService.resetPin(id, dto.pin);
  }
}
