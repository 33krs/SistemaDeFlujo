import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { findEligibleApprovers } from '../common/approval-eligibility.js';

export type NotificationType = 'approval_pending' | 'request_approved' | 'request_rejected' | 'request_escalated';

@Injectable()
export class NotificationsService {
  constructor(private prisma: PrismaService) {}

  async notifyUser(userId: string, type: NotificationType, message: string, requestId?: string) {
    await this.prisma.notification.create({ data: { userId, type, message, requestId } });
  }

  async notifyUsers(userIds: string[], type: NotificationType, message: string, requestId?: string) {
    if (userIds.length === 0) return;
    await this.prisma.notification.createMany({
      data: userIds.map((userId) => ({ userId, type, message, requestId })),
    });
  }

  /** Notifica a todos los usuarios habilitados para actuar sobre un paso recién habilitado. */
  async notifyApprovalPending(
    approverRole: string,
    requesterDepartment: string,
    message: string,
    requestId: string,
    requesterId?: string
  ) {
    const approvers = await findEligibleApprovers(this.prisma, approverRole, requesterDepartment);
    await this.notifyUsers(
      approvers.map((u) => u.id).filter((id) => id !== requesterId),
      'approval_pending',
      message,
      requestId
    );
  }

  async listMine(userId: string) {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async unreadCount(userId: string) {
    return this.prisma.notification.count({ where: { userId, read: false } });
  }

  async markRead(userId: string, id: string) {
    const notification = await this.prisma.notification.findUnique({ where: { id } });
    if (!notification) throw new NotFoundException('Notificación no encontrada');
    if (notification.userId !== userId) throw new ForbiddenException('No puedes modificar notificaciones ajenas');

    await this.prisma.notification.update({ where: { id }, data: { read: true } });
    return { success: true };
  }

  async markAllRead(userId: string) {
    await this.prisma.notification.updateMany({ where: { userId, read: false }, data: { read: true } });
    return { success: true };
  }
}
