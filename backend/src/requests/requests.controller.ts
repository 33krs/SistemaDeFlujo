import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { RequestsService } from './requests.service.js';
import { CreateRequestDto } from './dto/create-request.dto.js';
import { PaginationQueryDto } from './dto/pagination-query.dto.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser, AuthUser } from '../auth/current-user.decorator.js';

@Controller('requests')
@UseGuards(JwtAuthGuard)
export class RequestsController {
  constructor(private readonly requestsService: RequestsService) {}

  @Get()
  async getRequests(@CurrentUser() user: AuthUser, @Query() query: PaginationQueryDto) {
    return this.requestsService.getRequests(user, query.skip ?? 0, query.take ?? 20);
  }

  @Get('pending')
  async getPendingApprovals(@CurrentUser() user: AuthUser, @Query() query: PaginationQueryDto) {
    return this.requestsService.getPendingApprovals(user, query.skip ?? 0, query.take ?? 20);
  }

  @Get('stats')
  async getStats(@CurrentUser() user: AuthUser) {
    return this.requestsService.getStats(user);
  }

  @Get('mine')
  async getMyRequests(@CurrentUser() user: AuthUser, @Query() query: PaginationQueryDto) {
    return this.requestsService.getRequestsForUser(user.id, query.skip ?? 0, query.take ?? 20);
  }

  @Post()
  async createRequest(@Body() body: CreateRequestDto, @CurrentUser() user: AuthUser) {
    return this.requestsService.createRequest(body.data, body.type, user.id, user.department);
  }
}
