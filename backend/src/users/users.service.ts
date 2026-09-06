import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';

const SAFE_SELECT = {
  id: true,
  email: true,
  name: true,
  rut: true,
  department: true,
  role: true,
} satisfies Prisma.UserSelect;

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  async listUsers() {
    return this.prisma.user.findMany({ select: SAFE_SELECT, orderBy: { name: 'asc' } });
  }

  async createUser(dto: CreateUserDto) {
    const pinHash = await bcrypt.hash(dto.pin, 12);
    try {
      return await this.prisma.user.create({
        data: {
          email: dto.email,
          name: dto.name,
          rut: dto.rut,
          department: dto.department,
          role: dto.role,
          pinHash,
        },
        select: SAFE_SELECT,
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('Ya existe un usuario con ese correo');
      }
      throw e;
    }
  }

  async updateUser(id: string, dto: UpdateUserDto) {
    await this.assertExists(id);
    return this.prisma.user.update({ where: { id }, data: dto, select: SAFE_SELECT });
  }

  async resetPin(id: string, pin: string) {
    await this.assertExists(id);
    const pinHash = await bcrypt.hash(pin, 12);
    await this.prisma.user.update({
      where: { id },
      data: { pinHash, pinAttempts: 0, pinLockedUntil: null },
    });
    return { success: true };
  }

  private async assertExists(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('Usuario no encontrado');
  }
}
