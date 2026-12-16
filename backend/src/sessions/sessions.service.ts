import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateSessionDto } from './dto/create-session.dto';
import { UpdateSessionDto } from './dto/update-session.dto';
import { Session } from 'sessions/entities/session.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Quizz } from 'quizzs/entities/quizz.entity';
import { IsNull, Repository } from 'typeorm';
import { User } from 'users/entities/user.entity';

@Injectable()
export class SessionsService {
  constructor(
    @InjectRepository(Quizz)
    private quizzRepository: Repository<Quizz>,
    @InjectRepository(Session)
    private sessionRepository: Repository<Session>,
  ) {}

  async create(createSessionDto: CreateSessionDto, user: User) {
    const currentQuizz = await this.quizzRepository.findOne({
      where: { id: createSessionDto.quizzId, user: { id: user.id } },
    });
    if (!currentQuizz) {
      throw new NotFoundException('Quizz not found');
    }

    // Drop the unfinished sessions of this quizz; finished ones are kept.
    await this.sessionRepository.delete({
      quizz: { id: currentQuizz.id },
      finished_on: IsNull(),
    });

    const session = new Session();
    session.quizz = currentQuizz;
    session.started_on = new Date();
    return await this.sessionRepository.save(session);
  }

  async findOne(id: number) {
    const thisSession = await this.sessionRepository.findOne({
      where: { id: id },
      relations: ['quizz'],
    });
    if (!thisSession) {
      throw new NotFoundException('Session not found');
    }
    return thisSession;
  }

  async update(id: number, updateSessionDto: UpdateSessionDto) {
    const thisSession = await this.sessionRepository.findOne({
      where: { id: id },
    });
    if (!thisSession) {
      throw new NotFoundException('Session not found');
    }
    // 0 points is a valid score (nobody answered right).
    if (
      !updateSessionDto.winner_username ||
      updateSessionDto.winner_points == null
    ) {
      throw new BadRequestException(
        'Winner username or winner points not found',
      );
    }
    thisSession.winner_username = updateSessionDto.winner_username;
    thisSession.winner_points = updateSessionDto.winner_points;
    thisSession.finished_on = new Date();
    return await this.sessionRepository.save(thisSession);
  }
}
