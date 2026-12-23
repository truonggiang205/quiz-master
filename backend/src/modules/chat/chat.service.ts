import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { ConversationEntity, MessageEntity } from '../../entities/chat.entity.js';
import { UserEntity } from '../../entities/user.entity.js';

/** The only account fields a chat partner may receive. */
function toChatUser(user: UserEntity) {
  return { id: user.id, name: user.name, avatar: user.avatar, role: user.role };
}

@Injectable()
export class ChatService {
  constructor(
    @InjectRepository(ConversationEntity)
    private readonly convRepo: Repository<ConversationEntity>,
    @InjectRepository(MessageEntity)
    private readonly msgRepo: Repository<MessageEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
  ) {}

  async getConversations(userId: string) {
    // Note: SQLite JSON querying is limited in simple-json, so we fetch all and filter in memory if needed.
    // Or we use Like('%userId%') which is hacky but works for UUIDs in simple-json arrays.
    const allConvs = await this.convRepo.find({
      order: { lastMessageAt: 'DESC' },
    });

    const userConvs = allConvs.filter(c => c.participants.includes(userId));

    // Map other participant data
    const result = [];
    for (const conv of userConvs) {
      const otherId = conv.participants.find(id => id !== userId);
      const otherUser = otherId ? await this.userRepo.findOneBy({ id: otherId }) : null;
      
      const lastMessage = await this.msgRepo.findOne({
        where: { conversationId: conv.id },
        order: { createdAt: 'DESC' },
      });

      const unreadCount = await this.msgRepo.count({
        where: { conversationId: conv.id, senderId: otherId, isRead: false },
      });

      result.push({
        ...conv,
        otherUser: otherUser ? toChatUser(otherUser) : null,
        lastMessage,
        unreadCount,
      });
    }

    return result;
  }

  private async findOwnConversation(userId: string, conversationId: string) {
    const conv = await this.convRepo.findOneBy({ id: conversationId });
    return conv?.participants?.includes(userId) ? conv : null;
  }

  /** Marks the other side's messages as read and returns their id, or null if this is not the user's conversation. */
  async markAsRead(userId: string, conversationId: string): Promise<string | null> {
    const conv = await this.findOwnConversation(userId, conversationId);
    if (!conv) return null;

    await this.msgRepo
      .createQueryBuilder()
      .update(MessageEntity)
      .set({ isRead: true })
      .where('conversationId = :cid', { cid: conversationId })
      .andWhere('senderId != :uid', { uid: userId })
      .execute();
    return conv.participants.find((id) => id !== userId) ?? null;
  }

  async getMessages(userId: string, conversationId: string) {
    if (!(await this.findOwnConversation(userId, conversationId))) {
      throw new NotFoundException('Không tìm thấy cuộc hội thoại');
    }

    // Mark messages from other as read
    await this.markAsRead(userId, conversationId);

    const messages = await this.msgRepo.find({
      where: { conversationId },
      order: { createdAt: 'ASC' },
      relations: { sender: true },
    });
    return messages.map((message) => ({ ...message, sender: message.sender ? toChatUser(message.sender) : null }));
  }

  async sendMessage(senderId: string, receiverId: string, content: string) {
    if (senderId === receiverId) throw new BadRequestException('Không thể tự gửi tin nhắn cho chính mình');
    const [sender, receiver] = await Promise.all([
      this.userRepo.findOneBy({ id: senderId }),
      this.userRepo.findOneBy({ id: receiverId }),
    ]);
    if (!sender || !receiver || receiver.isActive === false) {
      throw new NotFoundException('Không tìm thấy người nhận');
    }

    let conv = null;
    const allConvs = await this.convRepo.find({
      order: { lastMessageAt: 'DESC' }
    });
    for (const c of allConvs) {
      if (c.participants.includes(senderId) && c.participants.includes(receiverId)) {
        conv = c;
        break;
      }
    }

    if (!conv) {
      conv = this.convRepo.create({
        participants: [senderId, receiverId],
        lastMessageAt: new Date(),
      });
      conv = await this.convRepo.save(conv);
    } else {
      conv.lastMessageAt = new Date();
      await this.convRepo.save(conv);
    }

    const msg = this.msgRepo.create({
      conversationId: conv.id,
      senderId,
      content,
    });
    const savedMsg = await this.msgRepo.save(msg);
    
    return { ...savedMsg, sender: toChatUser(sender) };
  }

  /**
   * Finds people the user already has a class or tutoring relationship with.
   * Anyone else is found only by typing their complete email address, so the
   * search cannot be used to collect names and emails.
   */
  async searchUsers(query: string, user: { id: string; role: string }) {
    const term = typeof query === 'string' ? query.trim() : '';
    if (!term) return [];

    const qb = this.userRepo
      .createQueryBuilder('user')
      .select(['user.id', 'user.name', 'user.email', 'user.avatar', 'user.role'])
      .where('user.id != :userId', { userId: user.id })
      .andWhere('user.isActive = true')
      .take(10);

    const like = `%${term.replace(/[\\%_]/g, '\\$&')}%`;
    if (user.role === 'ADMIN') {
      qb.andWhere('(user.name LIKE :like OR user.email LIKE :like)', { like });
    } else {
      // Only a teacher knows their students' emails, so only a teacher matches on them.
      const nameMatch = user.role === 'TEACHER' ? '(user.name LIKE :like OR user.email LIKE :like)' : 'user.name LIKE :like';
      qb.andWhere("user.role != 'ADMIN'").andWhere(
        new Brackets((where) => {
          where
            .where('user.email = :email', { email: term.toLowerCase() })
            .orWhere(`(${nameMatch} AND user.id IN (${ChatService.RELATED_USER_IDS}))`, { like });
        }),
      );
    }

    const found = await qb.getMany();
    const canSeeEmail = user.role !== 'STUDENT';
    return found.map((match) => ({
      ...toChatUser(match),
      email: canSeeEmail || match.email === term.toLowerCase() ? match.email : '',
    }));
  }

  /** Teachers, students and classmates of :userId, from every place a relationship is stored. */
  private static readonly RELATED_USER_IDS = `
    SELECT studentId FROM teacher_students WHERE teacherId = :userId
    UNION SELECT teacherId FROM teacher_students WHERE studentId = :userId
    UNION SELECT studentAccountId FROM teacher_student_profiles WHERE teacherId = :userId AND studentAccountId IS NOT NULL
    UNION SELECT teacherId FROM teacher_student_profiles WHERE studentAccountId = :userId
    UNION SELECT cs.studentId FROM class_students cs JOIN classes c ON c.id = cs.classId WHERE c.teacherId = :userId
    UNION SELECT c.teacherId FROM class_students cs JOIN classes c ON c.id = cs.classId WHERE cs.studentId = :userId
    UNION SELECT mate.studentId FROM class_students mine JOIN class_students mate ON mate.classId = mine.classId WHERE mine.studentId = :userId
  `;
}
