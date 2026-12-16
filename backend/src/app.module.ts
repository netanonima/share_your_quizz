import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { User } from './users/entities/user.entity';
import { Quizz } from './quizzs/entities/quizz.entity';
import { Question } from './questions/entities/question.entity';
import { Choice } from './choices/entities/choice.entity';
import { Media } from './medias/entities/media.entity';
import { Session } from './sessions/entities/session.entity';
import { UsersModule } from './users/users.module';
import { QuizzsModule } from './quizzs/quizzs.module';
import { QuestionsModule } from './questions/questions.module';
import { ChoicesModule } from './choices/choices.module';
import { MediasModule } from './medias/medias.module';
import { SessionsModule } from './sessions/sessions.module';
import { AuthModule } from './auth/auth.module';
import { PlaySocketsModule } from './play-sockets/play-sockets.module';
import { GameModule } from './game/game.module';
import { LeaderboardsModule } from './leaderboards/leaderboards.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // Used by the ThrottlerGuard on the auth and account routes only:
    // 10 requests per minute and per IP.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 10 }]),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'mysql',
        host: config.getOrThrow<string>('DB_HOST'),
        port: Number(config.get('DB_PORT', 3306)),
        username: config.getOrThrow<string>('DB_USER'),
        password: config.getOrThrow<string>('DB_PASS'),
        database: config.getOrThrow<string>('DB_NAME'),
        entities: [User, Quizz, Question, Choice, Media, Session],
        autoLoadEntities: true,
        synchronize: config.get('DB_SYNCHRONIZE') === 'true',
        logging: config.get('DB_LOGGING') === 'true',
      }),
    }),
    UsersModule,
    QuizzsModule,
    QuestionsModule,
    ChoicesModule,
    MediasModule,
    SessionsModule,
    AuthModule,
    PlaySocketsModule,
    GameModule,
    LeaderboardsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
