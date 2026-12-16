import {
  Controller,
  Post,
  Body,
  UseInterceptors,
  ClassSerializerInterceptor,
  UseGuards,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { ForgotPasswordDto } from 'users/dto/forgot-password';
import { ForgotPasswordRetrieveDto } from 'users/dto/forgot-password-retrieve.dto';
import { ConfirmAccountDto } from 'users/dto/confirm-account.dto';

@Controller('users')
@UseGuards(ThrottlerGuard)
@UseInterceptors(ClassSerializerInterceptor)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  create(@Body() createUserDto: CreateUserDto) {
    return this.usersService.create(createUserDto);
  }

  @Post('confirm-account')
  confirmAccount(@Body() confirmAccountDto: ConfirmAccountDto) {
    return this.usersService.confirmAccount(confirmAccountDto);
  }

  @Post('forgot-password-retrieve')
  forgotPasswordRetrieve(
    @Body() forgotPasswordRetrieveDto: ForgotPasswordRetrieveDto,
  ) {
    return this.usersService.forgotPasswordRetrieve(forgotPasswordRetrieveDto);
  }

  @Post('forgot-password')
  forgotPassword(@Body() forgotPasswordDto: ForgotPasswordDto) {
    return this.usersService.forgotPassword(forgotPasswordDto);
  }
}
