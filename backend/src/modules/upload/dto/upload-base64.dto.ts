import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export const UPLOAD_FOLDER = /^quiz-master(\/[^/.\\][^/\\]*)*$/;

export class UploadFolderDto {
  @ApiPropertyOptional({ example: 'quiz-master/avatar' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  @Matches(UPLOAD_FOLDER, { message: 'Thư mục tải lên không hợp lệ' })
  folder?: string;
}

export class UploadBase64Dto extends UploadFolderDto {
  // Cloudinary's uploader also accepts URLs and local file paths. Only inline
  // images may reach it, or a caller could upload files from this server.
  @ApiProperty({ example: 'data:image/png;base64,...' })
  @IsString()
  @Matches(/^data:image\/(png|jpe?g|gif|webp);base64,/, { message: 'Ảnh không đúng định dạng' })
  image!: string;
}
