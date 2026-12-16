import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { GetUser } from '../decorators/user.decorator';
import { User } from '../users/entities/user.entity';
import { LeaderboardsService } from './leaderboards.service';

/** Leaderboards can only be seen and deleted by the owner of the quizz. */
@Controller()
@UseGuards(JwtAuthGuard)
export class LeaderboardsController {
  constructor(private readonly leaderboards: LeaderboardsService) {}

  @Get('quizzs/:quizzId/leaderboards')
  list(@Param('quizzId', ParseIntPipe) quizzId: number, @GetUser() user: User) {
    return this.leaderboards.listForOwner(quizzId, user);
  }

  @Get('leaderboards/:id')
  findOne(@Param('id', ParseIntPipe) id: number, @GetUser() user: User) {
    return this.leaderboards.findOne(id, user);
  }

  @Delete('leaderboards/:id')
  @HttpCode(204)
  remove(@Param('id', ParseIntPipe) id: number, @GetUser() user: User) {
    return this.leaderboards.remove(id, user);
  }
}
