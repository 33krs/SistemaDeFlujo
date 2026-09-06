import { Controller, Get, Res, UseGuards } from '@nestjs/common';
import { FilesService } from './files.service.js';
import { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { Roles } from '../auth/roles.decorator.js';

@Controller('files')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('finanzas', 'rrhh', 'gerencia')
export class FilesController {
  constructor(private readonly filesService: FilesService) {}

  @Get('sii-csv')
  async downloadSII(@Res() res: Response) {
    const csv = await this.filesService.generateSII_CSV();
    res.header('Content-Type', 'text/csv');
    res.attachment('libro_compras_sii.csv');
    return res.send(csv);
  }

  @Get('previred-txt')
  async downloadPrevired(@Res() res: Response) {
    const txt = await this.filesService.generatePrevired_TXT();
    res.header('Content-Type', 'text/plain');
    res.attachment('vacaciones_previred.txt');
    return res.send(txt);
  }
}
