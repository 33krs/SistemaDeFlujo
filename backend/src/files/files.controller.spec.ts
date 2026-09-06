import { Test, TestingModule } from '@nestjs/testing';
import { FilesController } from './files.controller.js';
import { FilesService } from './files.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';

describe('FilesController', () => {
  let controller: FilesController;
  let filesService: { generateSII_CSV: ReturnType<typeof vi.fn>; generatePrevired_TXT: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    filesService = {
      generateSII_CSV: vi.fn().mockResolvedValue('csv-content'),
      generatePrevired_TXT: vi.fn().mockResolvedValue('txt-content'),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [FilesController],
      providers: [{ provide: FilesService, useValue: filesService }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<FilesController>(FilesController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('streams the SII CSV as an attachment', async () => {
    const res = { header: vi.fn(), attachment: vi.fn(), send: vi.fn() };

    await controller.downloadSII(res as any);

    expect(filesService.generateSII_CSV).toHaveBeenCalled();
    expect(res.attachment).toHaveBeenCalledWith('libro_compras_sii.csv');
    expect(res.send).toHaveBeenCalledWith('csv-content');
  });
});
