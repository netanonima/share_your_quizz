import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from 'auth/auth.module';
import { LeaderboardsModule } from 'leaderboards/leaderboards.module';
import { MediasModule } from 'medias/medias.module';
import { QuizzsModule } from 'quizzs/quizzs.module';
import { Session } from 'sessions/entities/session.entity';
import { SessionsModule } from 'sessions/sessions.module';
import { GameMediaController } from './game-media.controller';
import { GameGateway } from './game.gateway';
import { GameService } from './game.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Session]),
    AuthModule,
    LeaderboardsModule,
    MediasModule,
    QuizzsModule,
    SessionsModule,
  ],
  controllers: [GameMediaController],
  providers: [GameService, GameGateway],
})
export class GameModule {}
