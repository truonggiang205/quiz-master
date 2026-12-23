import { IsString, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class ResetUserPasswordDto {
  @ApiPropertyOptional({ description: 'Bỏ trống để hệ thống tự sinh mật khẩu ngẫu nhiên' })
  @ValidateIf((dto) => dto.newPassword !== undefined && dto.newPassword !== null && dto.newPassword !== '')
  @IsString()
  @MinLength(6, { message: 'Mật khẩu phải có ít nhất 6 ký tự' })
  @MaxLength(100)
  newPassword?: string;
}
