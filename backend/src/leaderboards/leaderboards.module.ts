import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Quizz } from '../quizzs/entities/quizz.entity';
import { LeaderboardEntry } from './entities/leaderboard-entry.entity';
import { Leaderboard } from './entities/leaderboard.entity';
import { LeaderboardsController } from './leaderboards.controller';
import { LeaderboardsService } from './leaderboards.service';

@Module({
  imports: [TypeOrmModule.forFeature([Leaderboard, LeaderboardEntry, Quizz])],
  controllers: [LeaderboardsController],
  providers: [LeaderboardsService],
  exports: [LeaderboardsService],
})
export class LeaderboardsModule {}
