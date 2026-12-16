import { IsIn, IsInt, IsString, Length, Min } from 'class-validator';

export class JoinDto {
  @IsString()
  @Length(6, 6)
  code: string;

  @IsString()
  @Length(1, 60)
  pseudo: string;
}

export class ResumeDto {
  @IsString()
  @Length(6, 6)
  code: string;

  @IsString()
  @Length(48, 48)
  token: string;
}

export class AnswerDto {
  @IsInt()
  @Min(0)
  questionIndex: number;

  @IsInt()
  choiceId: number;
}

export class KickDto {
  @IsString()
  @Length(36, 36)
  playerId: string;
}

export class SaveDto {
  // 'existing' and 'new' come with the leaderboards.
  @IsIn(['none'])
  mode: 'none';
}
