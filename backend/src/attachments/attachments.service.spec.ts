import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { AttachmentsService } from './attachments.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

vi.mock('node:fs/promises', () => ({ mkdir: vi.fn().mockResolvedValue(undefined), unlink: vi.fn().mockResolvedValue(undefined) }));

describe('AttachmentsService', () => {
  let service: AttachmentsService;
  let prisma: {
    request: { findUnique: ReturnType<typeof vi.fn> };
    attachment: {
      create: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      delete: ReturnType<typeof vi.fn>;
    };
  };

  beforeEach(async () => {
    prisma = {
      request: { findUnique: vi.fn() },
      attachment: {
        create: vi.fn().mockResolvedValue({}),
        findMany: vi.fn().mockResolvedValue([]),
        findUnique: vi.fn(),
        delete: vi.fn().mockResolvedValue({}),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [AttachmentsService, { provide: PrismaService, useValue: prisma }],
    }).compile();

    service = module.get<AttachmentsService>(AttachmentsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('assertCanUpload rejects a request that does not exist', async () => {
    prisma.request.findUnique.mockResolvedValue(null);
    await expect(service.assertCanUpload('req-1', 'user-1')).rejects.toThrow(NotFoundException);
  });

  it('assertCanUpload rejects a user who is not the requester', async () => {
    prisma.request.findUnique.mockResolvedValue({ id: 'req-1', requesterId: 'someone-else' });
    await expect(service.assertCanUpload('req-1', 'user-1')).rejects.toThrow(ForbiddenException);
  });

  it('assertCanUpload allows the requester', async () => {
    prisma.request.findUnique.mockResolvedValue({ id: 'req-1', requesterId: 'user-1' });
    await expect(service.assertCanUpload('req-1', 'user-1')).resolves.toMatchObject({ id: 'req-1' });
  });

  it('saveMetadata stores the original filename but a generated storage key', async () => {
    await service.saveMetadata('req-1', 'user-1', {
      originalname: 'boleta.pdf',
      mimetype: 'application/pdf',
      size: 1234,
      filename: 'random-uuid.pdf',
    });

    expect(prisma.attachment.create).toHaveBeenCalledWith({
      data: {
        requestId: 'req-1',
        uploadedById: 'user-1',
        fileName: 'boleta.pdf',
        mimeType: 'application/pdf',
        size: 1234,
        storageKey: 'random-uuid.pdf',
      },
    });
  });

  it('delete rejects a user who did not upload the attachment', async () => {
    prisma.attachment.findUnique.mockResolvedValue({ id: 'a1', uploadedById: 'someone-else', storageKey: 'x.pdf' });
    await expect(service.delete('a1', 'user-1')).rejects.toThrow(ForbiddenException);
    expect(prisma.attachment.delete).not.toHaveBeenCalled();
  });

  it('delete removes the DB record for the owning uploader', async () => {
    prisma.attachment.findUnique.mockResolvedValue({ id: 'a1', uploadedById: 'user-1', storageKey: 'x.pdf' });
    const result = await service.delete('a1', 'user-1');
    expect(result).toEqual({ success: true });
    expect(prisma.attachment.delete).toHaveBeenCalledWith({ where: { id: 'a1' } });
  });

  it('getById throws when the attachment does not exist', async () => {
    prisma.attachment.findUnique.mockResolvedValue(null);
    await expect(service.getById('missing')).rejects.toThrow(NotFoundException);
  });
});
