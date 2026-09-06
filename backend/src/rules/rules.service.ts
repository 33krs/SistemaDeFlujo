import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateRuleDto } from './dto/create-rule.dto.js';
import { UpdateRuleDto } from './dto/update-rule.dto.js';

@Injectable()
export class RulesService {
  constructor(private prisma: PrismaService) {}

  async createRule(data: CreateRuleDto) {
    return this.prisma.approvalRule.create({
      data: { ...data, condition: data.condition as object, actions: data.actions as object },
    });
  }

  async getRules() {
    return this.prisma.approvalRule.findMany({ orderBy: { priority: 'asc' } });
  }

  async updateRule(id: number, data: UpdateRuleDto) {
    return this.prisma.approvalRule.update({
      where: { id },
      data: {
        ...data,
        condition: data.condition as object | undefined,
        actions: data.actions as object | undefined,
      },
    });
  }
}
