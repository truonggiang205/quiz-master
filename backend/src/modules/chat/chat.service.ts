import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, Repository } from 'typeorm';
import { ConversationEntity, MessageEntity } from '../../entities/chat.entity.js';
import { UserEntity } from '../../entities/user.entity.js';
import { likeAny } from '../../common/utils/search.util.js';

const MAX_CONVERSATIONS = 100;
export const MESSAGE_PAGE_SIZE = 50;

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

  /** Conversations that include every given user, most recent first. */
  private conversationsOf(...userIds: string[]) {
    const qb = this.convRepo.createQueryBuilder('conv').orderBy('conv.lastMessageAt', 'DESC');
    // participants is stored as text: ["id1","id2"]
    userIds.forEach((id, i) => {
      qb.andWhere(`conv.participants LIKE :user${i}`, { [`user${i}`]: `%"${id.replace(/[\\%_]/g, '\\$&')}"%` });
    });
    return qb;
  }

  async getConversations(userId: string) {
    const conversations = await this.conversationsOf(userId).take(MAX_CONVERSATIONS).getMany();
    if (conversations.length === 0) return [];

    const ids = conversations.map((conv) => conv.id);
    const otherIdOf = (conv: ConversationEntity) => conv.participants.find((id) => id !== userId);
    const [users, lastMessages, unreadRows] = await Promise.all([
      this.userRepo.findBy({ id: In(conversations.map(otherIdOf).filter((id) => id !== undefined)) }),
      this.msgRepo
        .createQueryBuilder('msg')
        .where('msg.conversationId IN (:...ids)', { ids })
        .andWhere('msg.createdAt = (SELECT MAX(m.createdAt) FROM messages m WHERE m.conversationId = msg.conversationId)')
        .getMany(),
      this.msgRepo
        .createQueryBuilder('msg')
        .select('msg.conversationId', 'conversationId')
        .addSelect('COUNT(*)', 'unread')
        .where('msg.conversationId IN (:...ids)', { ids })
        .andWhere('msg.senderId != :userId', { userId })
        .andWhere('msg.isRead = false')
        .groupBy('msg.conversationId')
        .getRawMany<{ conversationId: string; unread: string }>(),
    ]);
    const userById = new Map(users.map((user) => [user.id, user]));
    const lastMessageOf = new Map(lastMessages.map((message) => [message.conversationId, message]));
    const unreadOf = new Map(unreadRows.map((row) => [row.conversationId, Number(row.unread)]));

    return conversations.map((conv) => {
      const otherUser = userById.get(otherIdOf(conv) ?? '');
      return {
        ...conv,
        otherUser: otherUser ? toChatUser(otherUser) : null,
        lastMessage: lastMessageOf.get(conv.id) ?? null,
        unreadCount: unreadOf.get(conv.id) ?? 0,
      };
    });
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

  /**
   * One page of messages in chronological order: the newest ones, or the ones
   * just before message `before`.
   */
  async getMessages(userId: string, conversationId: string, before?: string) {
    if (!(await this.findOwnConversation(userId, conversationId))) {
      throw new NotFoundException('Không tìm thấy cuộc hội thoại');
    }

    // Mark messages from other as read
    await this.markAsRead(userId, conversationId);

    const qb = this.msgRepo
      .createQueryBuilder('msg')
      .leftJoinAndSelect('msg.sender', 'sender')
      .where('msg.conversationId = :conversationId', { conversationId })
      .orderBy('msg.createdAt', 'DESC')
      .addOrderBy('msg.id', 'DESC')
      .take(MESSAGE_PAGE_SIZE);
    if (before) {
      // Compared inside MySQL: a JS Date would drop the microseconds of createdAt.
      qb.andWhere(
        '(msg.createdAt, msg.id) < (SELECT m.createdAt, m.id FROM messages m WHERE m.id = :before AND m.conversationId = :conversationId)',
        { before },
      );
    }
    const messages = (await qb.getMany()).reverse();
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

    let conv = await this.conversationsOf(senderId, receiverId).getOne();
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
      qb.andWhere(likeAny(['user.name', 'user.email'], 'like'), { like });
    } else {
      // Only a teacher knows their students' emails, so only a teacher matches on them.
      const nameMatch = likeAny(user.role === 'TEACHER' ? ['user.name', 'user.email'] : ['user.name'], 'like');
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
