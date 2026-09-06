import { Module, OnModuleInit } from '@nestjs/common';
import { AttachmentsService } from './attachments.service.js';
import { AttachmentsController } from './attachments.controller.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AuthModule } from '../auth/auth.module.js';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [AttachmentsController],
  providers: [AttachmentsService],
})
export class AttachmentsModule implements OnModuleInit {
  constructor(private attachmentsService: AttachmentsService) {}

  async onModuleInit() {
    await this.attachmentsService.ensureUploadsDir();
  }
}
