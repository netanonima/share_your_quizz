import { PartialType } from '@nestjs/mapped-types';
import { CreateQuestionDto } from './create-question.dto';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateQuestionDto extends PartialType(CreateQuestionDto) {
  @IsOptional()
  @IsString()
  readonly media: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  readonly mediaName: string;

  @IsOptional()
  @IsBoolean()
  readonly listen_first: boolean;

  @IsOptional()
  @IsBoolean()
  readonly progressive_image: boolean;
}
