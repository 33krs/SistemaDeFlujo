import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class FilesService {
  constructor(private prisma: PrismaService) {}

  async generateSII_CSV() {
    const requests = await this.prisma.request.findMany({
      where: { type: 'expense', status: 'approved' },
    });

    const header = 'TipoDTE;Folio;FechaEmision;RUTEmisor;RazonSocial;MontoNeto;MontoExento;MontoIVA;MontoTotal\n';

    const rows = requests
      .map((req) => {
        // El "Libro de Compras" del SII lleva el RUT/razón social de quien EMITIÓ la boleta o
        // factura (el proveedor), no el del empleado que rindió el gasto — son entidades distintas.
        const data = req.data as { amount?: number; providerRut?: string; providerName?: string };
        const montoTotal = data.amount || 0;
        const montoNeto = Math.round(montoTotal / 1.19);
        const iva = montoTotal - montoNeto;
        const rutEmisor = data.providerRut || 'SIN-RUT-PROVEEDOR';
        const razonSocial = data.providerName || 'Proveedor no informado';

        return `33;${req.id.substring(0, 8)};${req.createdAt.toISOString().split('T')[0]};${rutEmisor};${razonSocial};${montoNeto};0;${iva};${montoTotal}`;
      })
      .join('\n');

    return header + rows;
  }

  async generatePrevired_TXT() {
    const requests = await this.prisma.request.findMany({
      where: { type: 'vacation', status: 'approved' },
      include: { requester: true },
    });

    let txt = '';
    for (const req of requests) {
      const data = req.data as { days?: number; startDate?: string; endDate?: string };
      const rut = req.requester.rut || 'SIN-RUT';
      const days = data.days || 0;
      const start = data.startDate || '';
      const end = data.endDate || '';

      txt += `${rut.padEnd(10, ' ')}|${days.toString().padStart(2, '0')}|${start}|${end}\n`;
    }

    return txt;
  }
}
