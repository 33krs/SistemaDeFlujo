import { Module } from '@nestjs/common';
import { SignaturesService } from './signatures.service.js';
import { SignaturesController } from './signatures.controller.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { JobsModule } from '../jobs/jobs.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';

@Module({
  imports: [PrismaModule, JobsModule, AuthModule, NotificationsModule],
  providers: [SignaturesService],
  controllers: [SignaturesController],
})
export class SignaturesModule {}
