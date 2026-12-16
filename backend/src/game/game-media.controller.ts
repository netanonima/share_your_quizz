import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { GameService } from './game.service';

/**
 * Serves the media of a game's questions to the host screen. No account:
 * the token handed out in the host's state is the key. Express streams the
 * file from disk and handles range requests (seeking in videos).
 */
@Controller('game')
export class GameMediaController {
  constructor(private readonly games: GameService) {}

  @Get(':code/media/:index')
  media(
    @Param('code') code: string,
    @Param('index', ParseIntPipe) index: number,
    @Query('t') token: string,
    @Res() res: Response,
  ): void {
    const path = this.games.mediaFile(code, index, String(token ?? ''));
    res.sendFile(path, {
      headers: { 'Cache-Control': 'private, max-age=3600' },
    });
  }
}
