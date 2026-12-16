import { PartialType } from '@nestjs/mapped-types';
import { CreateQuestionDto } from './create-question.dto';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateQuestionDto extends PartialType(CreateQuestionDto) {
  @IsOptional()
  @IsString()
  readonly media: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  readonly mediaName: string;
}
