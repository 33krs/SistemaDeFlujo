import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Res,
  UnsupportedMediaTypeException,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { unlink } from 'node:fs/promises';
import { Response } from 'express';
import { AttachmentsService, ALLOWED_MIME_TYPES, MAX_FILE_SIZE_BYTES, UPLOADS_DIR } from './attachments.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser, AuthUser } from '../auth/current-user.decorator.js';

@Controller()
@UseGuards(JwtAuthGuard)
export class AttachmentsController {
  constructor(private readonly attachmentsService: AttachmentsService) {}

  @Post('requests/:requestId/attachments')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
        filename: (_req, file, cb) => cb(null, `${randomUUID()}${extname(file.originalname).slice(0, 10)}`),
      }),
      limits: { fileSize: MAX_FILE_SIZE_BYTES },
      fileFilter: (_req, file, cb) => {
        if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
          cb(new UnsupportedMediaTypeException('Solo se permiten imágenes (JPG, PNG, WEBP) o PDF'), false);
          return;
        }
        cb(null, true);
      },
    })
  )
  async upload(
    @Param('requestId') requestId: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthUser
  ) {
    if (!file) throw new BadRequestException('No se recibió ningún archivo');

    try {
      await this.attachmentsService.assertCanView(requestId, user);
      await this.attachmentsService.assertCanUpload(requestId, user.id);
    } catch (e) {
      // Multer has already written the file by the time access can be checked.
      if (file.path) await unlink(file.path).catch(() => undefined);
      throw e;
    }
    return this.attachmentsService.saveMetadata(requestId, user.id, file);
  }

  @Get('requests/:requestId/attachments')
  async list(@Param('requestId') requestId: string, @CurrentUser() user: AuthUser) {
    return this.attachmentsService.listForRequest(requestId, user);
  }

  @Get('attachments/:id/download')
  async download(@Param('id') id: string, @CurrentUser() user: AuthUser, @Res() res: Response) {
    const attachment = await this.attachmentsService.getForDownload(id, user);
    const filePath = this.attachmentsService.resolvePath(attachment.storageKey);

    if (!existsSync(filePath)) {
      res.status(404).json({ message: 'El archivo ya no está disponible' });
      return;
    }

    res.setHeader('Content-Type', attachment.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${sanitizeFilename(attachment.fileName)}"`);
    res.sendFile(filePath);
  }

  @Delete('attachments/:id')
  async remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.attachmentsService.delete(id, user.id);
  }
}

function sanitizeFilename(name: string) {
  return name.replace(/["\r\n]/g, '_');
}
