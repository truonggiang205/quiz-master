import { IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { NotificationTargetRole } from '../../../entities/notification.entity.js';

export class BroadcastNotificationDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  message!: string;

  @ApiProperty({ enum: ['ALL', 'TEACHER', 'STUDENT'] })
  @IsIn([NotificationTargetRole.ALL, NotificationTargetRole.TEACHER, NotificationTargetRole.STUDENT])
  targetRole!: NotificationTargetRole;
}
