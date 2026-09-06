import { Body, Controller, Get, Param, ParseIntPipe, Post, Put, UseGuards } from '@nestjs/common';
import { RulesService } from './rules.service.js';
import { CreateRuleDto } from './dto/create-rule.dto.js';
import { UpdateRuleDto } from './dto/update-rule.dto.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { Roles } from '../auth/roles.decorator.js';

@Controller('rules')
@UseGuards(JwtAuthGuard, RolesGuard)
export class RulesController {
  constructor(private readonly rulesService: RulesService) {}

  @Get()
  async getRules() {
    return this.rulesService.getRules();
  }

  @Post()
  @Roles('gerencia', 'rrhh')
  async createRule(@Body() body: CreateRuleDto) {
    return this.rulesService.createRule(body);
  }

  @Put(':id')
  @Roles('gerencia', 'rrhh')
  async updateRule(@Param('id', ParseIntPipe) id: number, @Body() body: UpdateRuleDto) {
    return this.rulesService.updateRule(id, body);
  }
}
