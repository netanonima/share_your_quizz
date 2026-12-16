import { IsInt, IsNotEmpty, IsString } from 'class-validator';

export class UpdateSessionDto {
  @IsNotEmpty()
  @IsString()
  readonly winner_username: string;

  @IsNotEmpty()
  @IsInt()
  readonly winner_points: number;
}
