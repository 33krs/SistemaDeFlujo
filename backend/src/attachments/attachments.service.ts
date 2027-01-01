import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { join } from 'node:path';
import { mkdir, unlink } from 'node:fs/promises';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthUser } from '../auth/current-user.decorator.js';
import { visibleRequestsWhere } from '../common/request-visibility.js';

export const UPLOADS_DIR = join(process.cwd(), 'uploads');
export const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

@Injectable()
export class AttachmentsService {
  constructor(private prisma: PrismaService) {}

  async ensureUploadsDir() {
    await mkdir(UPLOADS_DIR, { recursive: true });
  }

  /** Solo quien creó la solicitud puede adjuntar comprobantes a ella. */
  async assertCanUpload(requestId: string, userId: string) {
    const req = await this.prisma.request.findUnique({ where: { id: requestId } });
    if (!req) throw new NotFoundException('Solicitud no encontrada');
    if (req.requesterId !== userId) {
      throw new ForbiddenException('Solo el solicitante puede adjuntar comprobantes a esta solicitud');
    }
    return req;
  }

  async saveMetadata(
    requestId: string,
    uploadedById: string,
    file: { originalname: string; mimetype: string; size: number; filename: string }
  ) {
    return this.prisma.attachment.create({
      data: {
        requestId,
        uploadedById,
        fileName: file.originalname,
        mimeType: file.mimetype,
        size: file.size,
        storageKey: file.filename,
      },
    });
  }

  /** Answers "not found" for hidden requests, so their existence is not revealed. */
  async assertCanView(requestId: string, user: AuthUser) {
    const req = await this.prisma.request.findFirst({
      where: { AND: [{ id: requestId }, visibleRequestsWhere(user)] },
      select: { id: true },
    });
    if (!req) throw new NotFoundException('Solicitud no encontrada');
  }

  async listForRequest(requestId: string, user: AuthUser) {
    await this.assertCanView(requestId, user);
    return this.prisma.attachment.findMany({ where: { requestId }, orderBy: { createdAt: 'asc' } });
  }

  async getForDownload(id: string, user: AuthUser) {
    const attachment = await this.getById(id);
    await this.assertCanView(attachment.requestId, user);
    return attachment;
  }

  async getById(id: string) {
    const attachment = await this.prisma.attachment.findUnique({ where: { id } });
    if (!attachment) throw new NotFoundException('Adjunto no encontrado');
    return attachment;
  }

  async delete(id: string, userId: string) {
    const attachment = await this.getById(id);
    if (attachment.uploadedById !== userId) {
      throw new ForbiddenException('Solo quien subió el adjunto puede eliminarlo');
    }
    await this.prisma.attachment.delete({ where: { id } });
    await unlink(join(UPLOADS_DIR, attachment.storageKey)).catch(() => undefined);
    return { success: true };
  }

  resolvePath(storageKey: string) {
    return join(UPLOADS_DIR, storageKey);
  }
}
