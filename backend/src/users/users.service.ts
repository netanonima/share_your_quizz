import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateUserDto } from './dto/create-user.dto';
import { ForgotPasswordDto } from './dto/forgot-password';
import * as argon2 from 'argon2';
import { InjectRepository } from '@nestjs/typeorm';
import { User } from 'users/entities/user.entity';
import { IsNull, MoreThan, Repository } from 'typeorm';
import { MailService } from 'mail/mail.service';
import { ForgotPasswordRetrieveDto } from 'users/dto/forgot-password-retrieve.dto';
import moment from 'moment';
import { ConfigService } from '@nestjs/config';
import { ConfirmAccountDto } from 'users/dto/confirm-account.dto';
import { randomBytes } from 'crypto';

const SUPPORTED_LANGUAGES = ['en', 'fr', 'de', 'it', 'es'];

@Injectable()
export class UsersService {
  config = new ConfigService();
  constructor(
    @InjectRepository(User) private userRepository: Repository<User>,
    private readonly mailService: MailService,
  ) {}

  async create(createUserDto: CreateUserDto) {
    const existing = await this.userRepository.findOne({
      where: [
        { username: createUserDto.username },
        { email: createUserDto.email },
      ],
    });
    if (existing) {
      throw new ConflictException('Username or e-mail already in use.');
    }

    const user = new User();

    user.username = createUserDto.username;
    user.password = await this.hashPassword(createUserDto.password);
    user.email = createUserDto.email;
    user.language = SUPPORTED_LANGUAGES.includes(createUserDto.language)
      ? createUserDto.language
      : 'en';
    user.confirmation_token = this.generateToken();
    user.confirm_before = moment()
      .add(this.config.get('HOURS_FOR_ACCOUNT_CONFIRMATION'), 'hours')
      .toDate();

    // Without e-mail settings no confirmation link can be sent, so the
    // account is confirmed right away (local/dev setups).
    const emailEnabled = this.isEmailEnabled();
    if (!emailEnabled) {
      user.account_confirmed_on = new Date();
      user.confirmation_token = null;
      user.confirm_before = null;
    }

    let savedUser: User;
    try {
      savedUser = await this.userRepository.save(user);
    } catch (error) {
      throw new BadRequestException('Failed to create user.', {
        cause: error,
      });
    }

    if (emailEnabled) {
      try {
        await this.mailService.sendMail(
          savedUser.email,
          savedUser.username,
          savedUser.language,
          "'Share your quizz' account confirmation",
          user.confirmation_token,
          'account-confirmation',
        );
      } catch (error) {
        await this.userRepository.remove(savedUser);
        throw new BadRequestException(
          'Failed to send the confirmation e-mail.',
          { cause: error },
        );
      }
    }

    return savedUser;
  }

  async confirmAccount(confirmAccountDto: ConfirmAccountDto) {
    const currentTime = moment().toDate();

    const user = await this.userRepository.findOne({
      where: {
        username: confirmAccountDto.username,
        confirmation_token: confirmAccountDto.confirmation_token,
        confirm_before: MoreThan(currentTime),
        account_confirmed_on: IsNull(),
      },
    });

    if (!user) {
      throw new NotFoundException(
        `User with username ${confirmAccountDto.username} and this token not found, the delay is passed or this account was already confirmed.`,
      );
    }

    user.account_confirmed_on = currentTime;
    user.confirmation_token = null;
    user.confirm_before = null;

    try {
      return await this.userRepository.save(user);
    } catch (error) {
      throw new BadRequestException('Failed to confirm account.', {
        cause: error,
      });
    }
  }

  async forgotPasswordRetrieve(
    forgotPasswordRetrieveDto: ForgotPasswordRetrieveDto,
  ) {
    const user = await this.userRepository.findOne({
      where: {
        email: forgotPasswordRetrieveDto.email,
      },
    });

    // Same answer whether the e-mail exists or not.
    if (!user) {
      return;
    }

    user.confirmation_token = this.generateToken();
    user.confirm_before = moment()
      .add(this.config.get('MINUTES_FOR_PASSWORD_RESET'), 'minutes')
      .toDate();

    try {
      await this.userRepository.save(user);
      await this.mailService.sendMail(
        user.email,
        user.username,
        user.language,
        "'Share your quizz' password reset",
        user.confirmation_token,
        'password-reset',
      );
    } catch (error) {
      throw new BadRequestException('Failed to send the reset e-mail.', {
        cause: error,
      });
    }
  }

  async forgotPassword(forgotPasswordDto: ForgotPasswordDto) {
    const currentTime = moment().toDate();

    const user = await this.userRepository.findOne({
      where: {
        username: forgotPasswordDto.username,
        confirmation_token: forgotPasswordDto.confirmation_token,
        confirm_before: MoreThan(currentTime),
      },
    });

    if (!user) {
      throw new NotFoundException(
        `User with username ${forgotPasswordDto.username} and this token not found or the delay is passed.`,
      );
    }

    if (user.account_confirmed_on === null) {
      throw new NotFoundException(
        `User with username ${forgotPasswordDto.username} is not confirmed.`,
      );
    }

    user.password = await this.hashPassword(forgotPasswordDto.password);
    user.confirmation_token = null;
    user.confirm_before = null;

    try {
      return await this.userRepository.save(user);
    } catch (error) {
      throw new BadRequestException('Failed to update password.', {
        cause: error,
      });
    }
  }
  private generateToken(): string {
    return randomBytes(8).toString('hex');
  }

  private async hashPassword(password: string): Promise<string> {
    return await argon2.hash(password);
  }

  private dummyHash?: Promise<string>;

  // Verifies against a dummy hash when there is no stored hash, so that an
  // unknown username takes as long as a wrong password.
  async comparePassword(
    enteredPassword: string,
    storedPasswordHash: string | null,
  ): Promise<boolean> {
    this.dummyHash ??= argon2.hash('timing-equalizer');
    const hash = storedPasswordHash ?? (await this.dummyHash);
    try {
      const valid = await argon2.verify(hash, enteredPassword);
      return storedPasswordHash !== null && valid;
    } catch {
      return false;
    }
  }

  async findOne(id: number) {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }
    return user;
  }

  findByUsername(username: string): Promise<User | null> {
    return this.userRepository.findOne({ where: { username } });
  }

  private isEmailEnabled(): boolean {
    return Boolean(
      this.config.get('EMAIL_HOST') &&
      this.config.get('EMAIL_USER') &&
      this.config.get('EMAIL_PASSWORD') &&
      this.config.get('FRONTEND_URL'),
    );
  }
}
