import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import {
  NotificationEntity,
  NotificationType,
  NotificationTargetRole,
} from '../../entities/notification.entity.js';
import { UserEntity } from '../../entities/user.entity.js';

/** The bell shows recent notifications only. */
const MAX_NOTIFICATIONS = 100;

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(NotificationEntity)
    private readonly notificationRepo: Repository<NotificationEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
  ) {}

  /** Personal notifications of this user plus the general ones for their role. */
  private visibleTo(userId: string, role: string) {
    const targetRole = role === 'TEACHER' ? NotificationTargetRole.TEACHER : NotificationTargetRole.STUDENT;
    return new Brackets((where) => {
      where
        .where('(type = :personal AND recipientId = :userId)', { personal: NotificationType.PERSONAL, userId })
        .orWhere('(type = :general AND targetRole IN (:...targetRoles))', {
          general: NotificationType.GENERAL,
          targetRoles: [NotificationTargetRole.ALL, targetRole],
        });
    });
  }

  /** Adds the user to readBy in one statement, so two people reading at once do not overwrite each other. */
  private addReader(userId: string) {
    return this.notificationRepo
      .createQueryBuilder()
      .update(NotificationEntity)
      .set({ readBy: () => "JSON_ARRAY_APPEND(IF(JSON_VALID(readBy), readBy, '[]'), '$', :userId)" })
      .where("NOT JSON_CONTAINS(IF(JSON_VALID(readBy), readBy, '[]'), JSON_QUOTE(:userId))", { userId });
  }

  async getUserNotifications(userId: string, role: string) {
    const notifications = await this.notificationRepo
      .createQueryBuilder('notification')
      .where(this.visibleTo(userId, role))
      .orderBy('notification.createdAt', 'DESC')
      .take(MAX_NOTIFICATIONS)
      .getMany();
    return notifications.map(({ readBy, ...notification }) => ({
      ...notification,
      isRead: Array.isArray(readBy) && readBy.includes(userId),
    }));
  }

  async markAsRead(userId: string, notificationId: string) {
    const notification = await this.notificationRepo.findOneBy({ id: notificationId });
    if (!notification || (notification.type === NotificationType.PERSONAL && notification.recipientId !== userId)) {
      throw new NotFoundException('Không tìm thấy thông báo');
    }
    await this.addReader(userId).andWhere('id = :notificationId', { notificationId }).execute();
    return { success: true };
  }

  async markAllAsRead(userId: string, role: string) {
    await this.addReader(userId).andWhere(this.visibleTo(userId, role)).execute();
    return { success: true };
  }

  /** An invitation exists only as the personal notification that carries its link. */
  async findPersonalNotification(recipientId: string, actionUrl: string) {
    return this.notificationRepo.findOneBy({ type: NotificationType.PERSONAL, recipientId, actionUrl });
  }

  /** Makes the link single-use: every copy sent to this person stops being an invitation. */
  async consumeAction(recipientId: string, actionUrl: string) {
    await this.notificationRepo.update({ recipientId, actionUrl }, { actionUrl: null as any, actionText: null as any });
  }

  async hasPendingAction(actionUrl: string): Promise<boolean> {
    return (await this.notificationRepo.countBy({ type: NotificationType.PERSONAL, actionUrl })) > 0;
  }

  /** Withdraws the link from everyone it was sent to. */
  async cancelAction(actionUrl: string) {
    await this.notificationRepo.update(
      { type: NotificationType.PERSONAL, actionUrl },
      { actionUrl: null as any, actionText: null as any },
    );
  }

  // --- Helpers to create notifications ---

  async broadcastGeneralNotification(title: string, message: string, targetRole: NotificationTargetRole) {
    const notif = this.notificationRepo.create({
      title,
      message,
      type: NotificationType.GENERAL,
      targetRole,
      readBy: [],
    });
    return await this.notificationRepo.save(notif);
  }

  async createPersonalNotification(recipientId: string, title: string, message: string, actionUrl?: string, actionText?: string) {
    const notif = this.notificationRepo.create({
      title,
      message,
      type: NotificationType.PERSONAL,
      targetRole: NotificationTargetRole.NONE,
      recipientId,
      readBy: [],
      actionUrl,
      actionText
    });
    return await this.notificationRepo.save(notif);
  }
}
