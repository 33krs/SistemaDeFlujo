import { InjectQueue, OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger, OnModuleInit } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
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

  onModuleInit() {
    // Not awaited: queue commands wait for Redis, and the API has to start without it.
    void this.syncSchedule().catch((e) => this.logger.error(`Could not update the demo reset schedule: ${e}`));
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job | undefined, error: Error) {
    this.logger.error(`Demo reset failed (attempt ${job?.attemptsMade ?? '?'}): ${error.message}`);
  }

  private async syncSchedule() {
    if (isDemoMode()) {
      // A reset can lose a lock race against visitors, so it is retried.
      const opts = { attempts: 3, backoff: { type: 'exponential', delay: 60_000 } };
      await this.queue.upsertJobScheduler(SCHEDULER_ID, { pattern: RESET_CRON }, { name: 'reset', opts });
    } else {
      // Redis keeps schedulers, so one left over from a demo run has to be removed.
      await this.queue.removeJobScheduler(SCHEDULER_ID);
    }
  }

  /** Deletes ALL data and uploaded files, then restores the demo accounts. */
  async process() {
    // Checked again here: a job queued by an earlier demo run must never wipe a real database.
    if (!isDemoMode()) return;

    // One transaction, so a failure never leaves the demo without accounts. TRUNCATE locks the
    // tables: a visitor's write waits for the reset instead of breaking its foreign keys.
    await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`TRUNCATE "Signature", "ApprovalStep", "Attachment", "Request", "Notification", "ApprovalRule", "User" RESTART IDENTITY CASCADE`;
        await seedDemoData(tx);
      },
      { timeout: 30_000 }
    );
    await this.removeUploads();
    this.logger.log('Demo data restored');
  }

  private async removeUploads() {
    await mkdir(UPLOADS_DIR, { recursive: true });
    for (const file of await readdir(UPLOADS_DIR)) {
      // A mounted volume can hold entries the app may not delete, such as lost+found.
      await rm(join(UPLOADS_DIR, file), { recursive: true, force: true }).catch((e) =>
        this.logger.warn(`Could not remove upload ${file}: ${e}`)
      );
    }
  }
}
