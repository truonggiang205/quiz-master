import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateClassDto {
  @ApiProperty({ example: 'Toán 10A1', description: 'Tên lớp học' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @ApiProperty({ example: 'Lớp học thêm Toán thầy Giang', required: false })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 'Toán học', required: false })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  subject?: string;

  @ApiProperty({ example: false, required: false })
  @IsOptional()
  @IsBoolean()
  isPrivate?: boolean;
}

export class JoinClassDto {
  @ApiProperty({ example: 'MATH-1234', description: 'Mã tham gia lớp học' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  inviteCode!: string;
}
