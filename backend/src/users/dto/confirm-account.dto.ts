import { IsString, MinLength, MaxLength, IsNotEmpty } from 'class-validator';

export class ConfirmAccountDto {
  @IsString()
  @MinLength(4)
  @MaxLength(24)
  username: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(16)
  confirmation_token?: string;
}
