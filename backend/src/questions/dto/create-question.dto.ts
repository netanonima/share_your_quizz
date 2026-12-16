import { MaxLength, IsNotEmpty, IsString } from 'class-validator';

export class CreateQuestionDto {
  @IsNotEmpty()
  @IsString()
  @MaxLength(80)
  readonly question: string;
}
