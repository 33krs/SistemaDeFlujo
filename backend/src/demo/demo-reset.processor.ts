import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger, OnModuleInit } from '@nestjs/common';
import { Queue } from 'bullmq';
import { mkdir, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { UPLOADS_DIR } from '../attachments/attachments.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { seedDemoData } from './demo-data.js';
import { isDemoMode } from './demo-mode.js';

const SCHEDULER_ID = 'nightly-demo-reset';
const RESET_CRON = '0 4 * * *';

@Processor('demo')
export class DemoResetProcessor extends WorkerHost implements OnModuleInit {
  private readonly logger = new Logger(DemoResetProcessor.name);

  constructor(
    private prisma: PrismaService,
    @InjectQueue('demo') private queue: Queue
  ) {
    super();
  }

  async onModuleInit() {
    if (isDemoMode()) {
      await this.queue.upsertJobScheduler(SCHEDULER_ID, { pattern: RESET_CRON }, { name: 'reset' });
    } else {
      // Redis keeps schedulers, so one left over from a demo run has to be removed.
      await this.queue.removeJobScheduler(SCHEDULER_ID);
    }
  }

  /** Deletes ALL data and uploaded files, then restores the demo accounts. */
  async process() {
    // Checked again here: a job queued by an earlier demo run must never wipe a real database.
    if (!isDemoMode()) return;

    await this.prisma.$transaction([
      this.prisma.signature.deleteMany(),
      this.prisma.approvalStep.deleteMany(),
      this.prisma.attachment.deleteMany(),
      this.prisma.request.deleteMany(),
      this.prisma.notification.deleteMany(),
      this.prisma.approvalRule.deleteMany(),
      this.prisma.user.deleteMany(),
    ]);
    await mkdir(UPLOADS_DIR, { recursive: true });
    for (const file of await readdir(UPLOADS_DIR)) {
      await rm(join(UPLOADS_DIR, file), { force: true });
    }
    await seedDemoData(this.prisma);
    this.logger.log('Demo data restored');
  }
}
