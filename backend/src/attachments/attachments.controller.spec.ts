import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { AttachmentsController } from './attachments.controller.js';
import { AttachmentsService } from './attachments.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';

describe('AttachmentsController', () => {
  let controller: AttachmentsController;
  let attachmentsService: {
    assertCanView: ReturnType<typeof vi.fn>;
    assertCanUpload: ReturnType<typeof vi.fn>;
    saveMetadata: ReturnType<typeof vi.fn>;
    listForRequest: ReturnType<typeof vi.fn>;
    getById: ReturnType<typeof vi.fn>;
    resolvePath: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
  };

  const user = { id: 'user-1', role: 'finanzas', department: 'Finanzas' };

  beforeEach(async () => {
    attachmentsService = {
      assertCanView: vi.fn().mockResolvedValue(undefined),
      assertCanUpload: vi.fn().mockResolvedValue({ id: 'req-1' }),
      saveMetadata: vi.fn().mockResolvedValue({ id: 'att-1' }),
      listForRequest: vi.fn().mockResolvedValue([]),
      getById: vi.fn(),
      resolvePath: vi.fn(),
      delete: vi.fn().mockResolvedValue({ success: true }),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AttachmentsController],
      providers: [{ provide: AttachmentsService, useValue: attachmentsService }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<AttachmentsController>(AttachmentsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('rejects an upload call with no file', async () => {
    await expect(controller.upload('req-1', undefined as any, user)).rejects.toThrow(BadRequestException);
    expect(attachmentsService.assertCanUpload).not.toHaveBeenCalled();
  });

  it('checks ownership before saving metadata for a valid upload', async () => {
    const file = { originalname: 'boleta.pdf', mimetype: 'application/pdf', size: 100, filename: 'x.pdf' } as any;

    await controller.upload('req-1', file, user);

    expect(attachmentsService.assertCanUpload).toHaveBeenCalledWith('req-1', 'user-1');
    expect(attachmentsService.saveMetadata).toHaveBeenCalledWith('req-1', 'user-1', file);
  });

  it('scopes delete to the authenticated user, never trusting a client-supplied owner', async () => {
    await controller.remove('att-1', user);
    expect(attachmentsService.delete).toHaveBeenCalledWith('att-1', 'user-1');
  });
});
