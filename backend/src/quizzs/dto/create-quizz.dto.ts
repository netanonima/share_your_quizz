import { MaxLength, IsNotEmpty, IsString } from 'class-validator';

export class CreateQuizzDto {
  @IsNotEmpty()
  @IsString()
  @MaxLength(80)
  readonly quizz: string;
}
