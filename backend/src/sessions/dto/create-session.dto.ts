import { IsNotEmpty, IsInt } from 'class-validator';

export class CreateSessionDto {
  @IsNotEmpty()
  @IsInt()
  readonly quizzId: number;
}
