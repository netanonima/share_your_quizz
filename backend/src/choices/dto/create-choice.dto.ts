import { MaxLength, IsNotEmpty, IsBoolean, IsString } from 'class-validator';

export class CreateChoiceDto {
  @IsNotEmpty()
  @IsString()
  @MaxLength(80)
  readonly choice: string;

  @IsNotEmpty()
  @IsBoolean()
  readonly is_correct: boolean;
}
