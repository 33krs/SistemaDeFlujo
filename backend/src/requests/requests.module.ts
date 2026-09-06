import { Module } from '@nestjs/common';
import { RequestsService } from './requests.service.js';
import { RequestsController } from './requests.controller.js';
import { WorkflowModule } from '../workflow/workflow.module.js';
import { AuthModule } from '../auth/auth.module.js';

@Module({
  imports: [WorkflowModule, AuthModule],
  controllers: [RequestsController],
  providers: [RequestsService]
})
export class RequestsModule {}
