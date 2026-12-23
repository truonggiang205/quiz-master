import {
  WebSocketGateway,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayInit,
} from '@nestjs/websockets';
import { Logger, UsePipes, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Server, Socket } from 'socket.io';
import { ChatService } from './chat.service.js';
import { ReadMessagesDto, SendMessageDto, TypingDto } from './dto/chat.dto.js';
import { createCorsOptions } from '../../common/config/cors.config.js';
import { getJwtSecret } from '../../common/config/jwt.config.js';
import { AccessTokenPayload, AccountAccessService } from '../auth/account-access.service.js';

const roomOf = (userId: string) => `user:${userId}`;

@WebSocketGateway({
  cors: {
    credentials: true,
    // Built per request because `.env` is not loaded yet when this file is imported.
    origin: (origin: string | undefined, callback: (error: Error | null, allow?: boolean) => void) =>
      (createCorsOptions().origin as any)(origin, callback),
  },
})
@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
export class ChatGateway implements OnGatewayInit, OnGatewayConnection {
  private readonly logger = new Logger(ChatGateway.name);

  @WebSocketServer()
  server: Server;

  constructor(
    private readonly chatService: ChatService,
    private readonly jwtService: JwtService,
    private readonly accountAccess: AccountAccessService,
  ) {}

  /** The identity comes only from the token, and is settled before the connection is accepted. */
  afterInit(server: Server) {
    server.use(async (client, next) => {
      try {
        await this.authenticate(client);
        next();
      } catch {
        next(new Error('UNAUTHORIZED'));
      }
    });
  }

  private async authenticate(client: Socket): Promise<string> {
    const token = client.handshake.auth?.token;
    if (typeof token !== 'string' || !token) throw new Error('Missing token');
    const payload = await this.jwtService.verifyAsync<AccessTokenPayload>(token, { secret: getJwtSecret() });
    const user = await this.accountAccess.resolve(payload);
    client.data.userId = user.id;
    return user.id;
  }

  /** A socket outlives its HTTP session, so writes re-check expiry, lock and password change. */
  private async currentUserId(client: Socket): Promise<string | null> {
    try {
      return await this.authenticate(client);
    } catch {
      client.disconnect(true);
      return null;
    }
  }

  async handleConnection(client: Socket) {
    await client.join(roomOf(client.data.userId));
  }

  @SubscribeMessage('sendMessage')
  async handleMessage(@ConnectedSocket() client: Socket, @MessageBody() payload: SendMessageDto) {
    const senderId = await this.currentUserId(client);
    if (!senderId) return;

    try {
      const msg = await this.chatService.sendMessage(senderId, payload.receiverId, payload.content);
      this.server.to(roomOf(payload.receiverId)).emit('newMessage', msg);
      client.emit('messageSent', msg);
    } catch (e) {
      this.logger.warn(`sendMessage failed: ${e instanceof Error ? e.message : e}`);
      client.emit('messageError', { message: 'Không gửi được tin nhắn' });
    }
  }

  @SubscribeMessage('typing')
  handleTyping(@ConnectedSocket() client: Socket, @MessageBody() payload: TypingDto) {
    this.server
      .to(roomOf(payload.receiverId))
      .emit('userTyping', { userId: client.data.userId, isTyping: payload.isTyping });
  }

  @SubscribeMessage('readMessages')
  async handleReadMessages(@ConnectedSocket() client: Socket, @MessageBody() payload: ReadMessagesDto) {
    const readerId = await this.currentUserId(client);
    if (!readerId) return;

    const otherId = await this.chatService.markAsRead(readerId, payload.conversationId);
    if (otherId) {
      this.server
        .to(roomOf(otherId))
        .emit('messagesRead', { userId: readerId, conversationId: payload.conversationId });
    }
  }
}
