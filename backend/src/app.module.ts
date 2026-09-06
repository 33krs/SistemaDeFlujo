import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { RulesModule } from './rules/rules.module.js';
import { WorkflowModule } from './workflow/workflow.module.js';
import { RequestsModule } from './requests/requests.module.js';
import { AuthModule } from './auth/auth.module.js';
import { SignaturesModule } from './signatures/signatures.module.js';
import { JobsModule } from './jobs/jobs.module.js';
import { FilesModule } from './files/files.module.js';
import { UsersModule } from './users/users.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { AttachmentsModule } from './attachments/attachments.module.js';
import { validateEnv } from './config/env.validation.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 60 }],
    }),
    PrismaModule,
    RulesModule,
    WorkflowModule,
    RequestsModule,
    AuthModule,
    SignaturesModule,
    JobsModule,
    FilesModule,
    UsersModule,
    NotificationsModule,
    AttachmentsModule,
  ],
  controllers: [AppController],
  providers: [AppService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
