import { ArrayMaxSize, ArrayMinSize, IsArray, IsObject } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { CreateUserDto } from './create-user.dto.js';

export class CreateUsersDto {
  /** Rows are validated one by one in the service, so a bad row does not reject the others. */
  @ApiProperty({ type: [CreateUserDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsObject({ each: true })
  users!: object[];
}
