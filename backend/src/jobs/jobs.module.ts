import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { EscalationProcessor } from './escalation.processor/escalation.processor.js';
import { DemoResetProcessor } from '../demo/demo-reset.processor.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';

@Module({
  imports: [
    PrismaModule,
    NotificationsModule,
    BullModule.forRoot({
      connection: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379'),
      },
    }),
    BullModule.registerQueue({
      name: 'escalations',
    }),
    BullModule.registerQueue({ name: 'demo' }),
  ],
  providers: [EscalationProcessor, DemoResetProcessor],
  exports: [
    BullModule.registerQueue({
      name: 'escalations',
    })
  ]
})
export class JobsModule {}
