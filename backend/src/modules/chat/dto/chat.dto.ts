import { IsBoolean, IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class SendMessageDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  receiverId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  content!: string;
}

export class TypingDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  receiverId!: string;

  @IsBoolean()
  isTyping!: boolean;
}

export class ReadMessagesDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  conversationId!: string;
}
