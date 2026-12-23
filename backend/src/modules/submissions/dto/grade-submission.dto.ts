import { IsArray, IsNotEmpty, IsNumber, IsString, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

export class QuestionGradeDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  questionId!: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  scoreAwarded!: number;
}

export class GradeSubmissionDto {
  @ApiProperty({ type: [QuestionGradeDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuestionGradeDto)
  grades!: QuestionGradeDto[];
}
