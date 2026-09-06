import { Test, TestingModule } from '@nestjs/testing';
import { FilesService } from './files.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

describe('FilesService', () => {
  let service: FilesService;
  let prisma: { request: { findMany: ReturnType<typeof vi.fn> } };

  beforeEach(async () => {
    prisma = { request: { findMany: vi.fn() } };

    const module: TestingModule = await Test.createTestingModule({
      providers: [FilesService, { provide: PrismaService, useValue: prisma }],
    }).compile();

    service = module.get<FilesService>(FilesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('builds the SII CSV using the invoice provider RUT/name, not the requesting employee', async () => {
    prisma.request.findMany.mockResolvedValue([
      {
        id: 'req-12345678',
        createdAt: new Date('2026-01-15'),
        data: { amount: 11900, providerRut: '76.111.222-3', providerName: 'Ferretería Central' },
      },
    ]);

    const csv = await service.generateSII_CSV();

    expect(csv).toContain('76.111.222-3');
    expect(csv).toContain('Ferretería Central');
    // 11900 / 1.19 = 10000 neto, 1900 IVA
    expect(csv).toContain('10000;0;1900;11900');
  });

  it('falls back to a clear placeholder when no provider RUT/name was captured on the request', async () => {
    prisma.request.findMany.mockResolvedValue([{ id: 'req-1', createdAt: new Date(), data: { amount: 1000 } }]);

    const csv = await service.generateSII_CSV();

    expect(csv).toContain('SIN-RUT-PROVEEDOR');
    expect(csv).toContain('Proveedor no informado');
  });
});
