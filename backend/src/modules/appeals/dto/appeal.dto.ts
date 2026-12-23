import { IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { AppealStatus } from '../../../entities/appeal.entity.js';

export class CreateAppealDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập lý do phúc khảo' })
  @MaxLength(5000)
  reason!: string;
}

export class ReplyAppealDto {
  @ApiProperty({ enum: [AppealStatus.APPROVED, AppealStatus.REJECTED] })
  @IsIn([AppealStatus.APPROVED, AppealStatus.REJECTED])
  status!: AppealStatus;

  @ApiProperty()
  @IsString()
  @MaxLength(5000)
  reply!: string;
}
