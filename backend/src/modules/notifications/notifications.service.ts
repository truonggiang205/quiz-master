import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  NotificationEntity,
  NotificationType,
  NotificationTargetRole,
} from '../../entities/notification.entity.js';
import { UserEntity } from '../../entities/user.entity.js';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(NotificationEntity)
    private readonly notificationRepo: Repository<NotificationEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
  ) {}

  async getUserNotifications(userId: string, role: string) {
    const notifications = await this.notificationRepo.find({
      order: { createdAt: 'DESC' },
    });

    const userRoleEnum = role === 'TEACHER' ? NotificationTargetRole.TEACHER : NotificationTargetRole.STUDENT;

    // Filter relevant notifications
    const relevant = notifications.filter(n => {
      if (n.type === NotificationType.PERSONAL && n.recipientId === userId) {
        return true;
      }
      if (n.type === NotificationType.GENERAL && (n.targetRole === NotificationTargetRole.ALL || n.targetRole === userRoleEnum)) {
        return true;
      }
      return false;
    });

    // Map to add `isRead` flag for this specific user
    return relevant.map(n => {
      // Safely parse readBy array (fallback for DB issues)
      let readByArray: string[] = [];
      try {
        readByArray = typeof n.readBy === 'string' ? JSON.parse(n.readBy) : (n.readBy || []);
      } catch (e) {
        readByArray = [];
      }

      return {
        ...n,
        isRead: readByArray.includes(userId),
      };
    });
  }

  async markAsRead(userId: string, notificationId: string) {
    const notification = await this.notificationRepo.findOneBy({ id: notificationId });
    if (!notification || (notification.type === NotificationType.PERSONAL && notification.recipientId !== userId)) {
      throw new NotFoundException('Không tìm thấy thông báo');
    }

    let readByArray: string[] = [];
    try {
      readByArray = typeof notification.readBy === 'string' ? JSON.parse(notification.readBy) : (notification.readBy || []);
    } catch (e) {
      readByArray = [];
    }

    if (!readByArray.includes(userId)) {
      readByArray.push(userId);
      notification.readBy = readByArray;
      await this.notificationRepo.save(notification);
    }

    return { success: true };
  }

  async markAllAsRead(userId: string, role: string) {
    const notifications = await this.getUserNotifications(userId, role);
    const unread = notifications.filter(n => !n.isRead);

    for (const n of unread) {
      const entity = await this.notificationRepo.findOneBy({ id: n.id });
      if (entity) {
        let readByArray: string[] = [];
        try {
          readByArray = typeof entity.readBy === 'string' ? JSON.parse(entity.readBy) : (entity.readBy || []);
        } catch (e) {
          readByArray = [];
        }
        if (!readByArray.includes(userId)) {
          readByArray.push(userId);
          entity.readBy = readByArray;
          await this.notificationRepo.save(entity);
        }
      }
    }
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
