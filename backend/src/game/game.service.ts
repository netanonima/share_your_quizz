import {
  Injectable,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes, randomInt } from 'crypto';
import { QueryFailedError, Repository } from 'typeorm';
import { LeaderboardsService } from 'leaderboards/leaderboards.service';
import { MediasService } from 'medias/medias.service';
import { Question } from 'questions/entities/question.entity';
import { QuizzsService } from 'quizzs/quizzs.service';
import { Session } from 'sessions/entities/session.entity';
import { SessionsService } from 'sessions/sessions.service';
import { Game, normalizePseudo, pseudoKey } from './game';
import { GameError, GameQuestion, MediaType, Player } from './game.types';

export const SUPPORTED_LOCALES = ['en', 'fr', 'de', 'it', 'es'];
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;
const CLEANUP_EVERY_MS = 10 * 60_000;
const KEEP_ENDED_MS = 60 * 60_000;
const KEEP_IDLE_MS = 6 * 60 * 60_000;

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function mediaType(extension: string, stored: string): MediaType | null {
  const ext = extension.toLowerCase();
  if (['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext)) return 'image';
  if (['mp3', 'ogg', 'wav', 'm4a'].includes(ext)) return 'audio';
  if (['mp4', 'webm'].includes(ext)) return 'video';
  return ['image', 'audio', 'video'].includes(stored)
    ? (stored as MediaType)
    : null;
}

/** Keeps the games in progress, in memory. */
@Injectable()
export class GameService implements OnModuleInit, OnModuleDestroy {
  private readonly games = new Map<string, Game>();
  private timer?: NodeJS.Timeout;
  /** Set by the gateway: called when a game is dropped from memory. */
  onRemove: (game: Game) => void = () => {};

  constructor(
    @InjectRepository(Session)
    private readonly sessionRepository: Repository<Session>,
    private readonly quizzsService: QuizzsService,
    private readonly sessionsService: SessionsService,
    private readonly mediasService: MediasService,
    private readonly leaderboards: LeaderboardsService,
    private readonly config: ConfigService,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => this.cleanup(Date.now()), CLEANUP_EVERY_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  get(code: string): Game {
    const game = this.games.get(String(code).toUpperCase());
    if (!game) {
      throw new GameError('GAME_NOT_FOUND', 'No game with this code.');
    }
    return game;
  }

  /**
   * The game of a session, for its owner. Creates it on the first call;
   * the quizz's other games are ended and returned so they can be notified.
   */
  async openForHost(
    userId: number,
    sessionId: number,
    locale: string,
  ): Promise<{ game: Game; closed: Game[] }> {
    const existing = [...this.games.values()].find(
      (g) => g.sessionId === sessionId && g.phase !== 'ended',
    );
    if (existing) {
      if (existing.ownerId !== userId) {
        throw new GameError('FORBIDDEN', 'This game is not yours.');
      }
      return { game: existing, closed: [] };
    }

    const session = await this.sessionRepository.findOne({
      where: { id: sessionId },
      relations: ['quizz', 'quizz.user'],
    });
    if (!session || session.quizz?.user?.id !== userId) {
      throw new GameError('FORBIDDEN', 'This game is not yours.');
    }
    if (session.finished_on) {
      throw new GameError('GAME_OVER', 'This game is over.');
    }

    const quizz = await this.quizzsService.findOne(session.quizz.id);
    const ordered = quizz.param_shuffle_questions
      ? shuffle(quizz.questions)
      : [...quizz.questions].sort((a, b) => a.id - b.id);
    const now = Date.now();

    const closed = [...this.games.values()].filter(
      (g) => g.quizzId === quizz.id && g.phase !== 'ended',
    );
    closed.forEach((g) => g.end(now));

    const game = new Game({
      code: this.newCode(),
      sessionId,
      quizzId: quizz.id,
      ownerId: userId,
      title: quizz.quizz,
      locale: SUPPORTED_LOCALES.includes(locale) ? locale : 'en',
      mediaToken: randomBytes(16).toString('hex'),
      questions: ordered.map((q) =>
        this.toGameQuestion(q, quizz.param_shuffle_choices),
      ),
      now,
    });
    this.games.set(game.code, game);
    return { game, closed };
  }

  /** Checks a pseudo, then adds the player. */
  async join(game: Game, rawPseudo: string, ip: string): Promise<Player> {
    const pseudo = normalizePseudo(rawPseudo ?? '');
    if (!pseudo) {
      throw new GameError(
        'PSEUDO_INVALID',
        'A pseudo has between 2 and 20 characters.',
      );
    }
    if (await this.pseudoUsedByQuizz(game.quizzId, pseudoKey(pseudo))) {
      throw new GameError(
        'PSEUDO_TAKEN',
        'This pseudo was already given for this quizz.',
      );
    }
    return game.addPlayer(pseudo, ip, Date.now());
  }

  /** Saves the winner once the podium is shown (game history). */
  async recordWinner(game: Game): Promise<void> {
    const winner = game.ranking().at(0);
    if (!winner) return;
    try {
      await this.sessionsService.update(game.sessionId, {
        winner_username: winner.pseudo,
        winner_points: winner.score,
      });
    } catch (err) {
      console.error(`Session ${game.sessionId} result not saved:`, err);
    }
  }

  /** File to serve for a question's media, checked against the game's token. */
  mediaFile(code: string, index: number, token: string): string {
    const game = this.games.get(String(code).toUpperCase());
    const media = game?.questions.at(index)?.media;
    if (!game || index < 0 || token !== game.mediaToken || !media) {
      throw new NotFoundException();
    }
    try {
      return this.mediasService.assertInsideMediaRoot(media.path);
    } catch {
      throw new NotFoundException();
    }
  }

  cleanup(now: number): void {
    for (const [code, game] of this.games) {
      const ended = game.endedAt !== null && now - game.endedAt > KEEP_ENDED_MS;
      const idle = now - game.lastActivity > KEEP_IDLE_MS;
      if (ended || idle) {
        this.games.delete(code);
        this.onRemove(game);
      }
    }
  }

  /** A pseudo already in one of the quizz's leaderboards is taken. */
  private pseudoUsedByQuizz(quizzId: number, key: string): Promise<boolean> {
    return this.leaderboards.isPseudoTaken(quizzId, key);
  }

  /** Loads the quizz's leaderboards for the save step. */
  async loadSaveOptions(game: Game): Promise<void> {
    game.saveOptions = await this.leaderboards.listForQuizz(game.quizzId);
  }

  /**
   * Adds every player's final score to a leaderboard (an existing one of
   * the quizz, or a new one), then ends the game. Scores come from the
   * game itself, never from a client.
   */
  async saveScores(
    game: Game,
    target:
      | { mode: 'existing'; leaderboardId: number }
      | { mode: 'new'; name: string },
  ): Promise<void> {
    if (game.phase !== 'save') {
      throw new GameError('NOT_NOW', 'The game is not over yet.');
    }
    try {
      await this.leaderboards.saveScores(
        game.quizzId,
        game.sessionId,
        target,
        game.ranking().map((p) => ({
          pseudo: p.pseudo,
          pseudoKey: p.key,
          score: p.score,
          ip: p.ip,
        })),
      );
    } catch (err) {
      if (err instanceof QueryFailedError && /Duplicate/i.test(err.message)) {
        throw new GameError(
          'PSEUDO_CONFLICT',
          'A pseudo of this game is already in a leaderboard of this quizz.',
        );
      }
      if (err instanceof NotFoundException) {
        throw new GameError('LEADERBOARD_NOT_FOUND', 'Leaderboard not found.');
      }
      throw err;
    }
    game.end(Date.now());
  }

  private toGameQuestion(q: Question, shuffleChoices: boolean): GameQuestion {
    const choices = (q.choices ?? []).map((c) => ({
      id: c.id,
      text: c.choice,
      correct: !!c.is_correct,
    }));
    let media: GameQuestion['media'] = null;
    if (q.media) {
      const type = mediaType(q.media.extension, q.media.type);
      const path = `${q.media.file_path}${q.media.filename}.${q.media.extension}`;
      if (type) media = { type, path: path.replace(/\\/g, '/') };
    }
    return {
      id: q.id,
      text: q.question,
      choices: shuffleChoices
        ? shuffle(choices)
        : choices.sort((a, b) => a.id - b.id),
      media,
      listenFirst: !!q.listen_first,
      progressiveImage: !!q.progressive_image,
    };
  }

  private newCode(): string {
    for (;;) {
      let code = '';
      for (let i = 0; i < CODE_LENGTH; i++) {
        code += CODE_ALPHABET.charAt(randomInt(CODE_ALPHABET.length));
      }
      if (!this.games.has(code)) return code;
    }
  }

  /** Real client IP, behind TRUST_PROXY reverse proxies. */
  clientIp(address: string, forwardedFor: string | string[] | undefined) {
    const hops = Number(this.config.get('TRUST_PROXY', 0));
    const header = Array.isArray(forwardedFor)
      ? forwardedFor.join(',')
      : (forwardedFor ?? '');
    const chain = header
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const ip =
      hops > 0 && chain.length > 0
        ? (chain.at(Math.max(0, chain.length - hops)) ?? address)
        : address;
    return ip.replace(/^::ffff:/, '');
  }
}
