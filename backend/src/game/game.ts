import { randomBytes, randomUUID } from 'crypto';
import {
  Answer,
  GameError,
  GameInit,
  GameQuestion,
  Phase,
  Player,
} from './game.types';
import { pointsFor, rankScores } from './scoring';

export const MAX_PLAYERS = 200;
export const PSEUDO_MIN = 2;
export const PSEUDO_MAX = 20;

/** Trims and collapses spaces; returns null when the pseudo is not acceptable. */
export function normalizePseudo(raw: string): string | null {
  const pseudo = raw.replace(/\s+/g, ' ').trim();
  const length = [...pseudo].length;
  if (length < PSEUDO_MIN || length > PSEUDO_MAX) return null;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(pseudo)) return null;
  return pseudo;
}

/**
 * Key used to compare pseudos: case and accents ignored ("Léa" = "lea"),
 * like the database does, so a pseudo is never accepted here and refused
 * when the scores are saved.
 */
export function pseudoKey(pseudo: string): string {
  return pseudo.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/**
 * One game in progress. Pure logic: no I/O, the current time is passed in,
 * so every rule can be tested without a server.
 */
export class Game {
  readonly code: string;
  readonly sessionId: number;
  readonly quizzId: number;
  readonly ownerId: number;
  readonly title: string;
  readonly locale: string;
  readonly mediaToken: string;
  readonly questions: GameQuestion[];

  phase: Phase = 'lobby';
  /** Index of the current question, -1 before the first one. */
  index = -1;
  /** When the choices of the current question were shown. */
  openedAt = 0;
  hostSocketId: string | null = null;
  /** Leaderboards the scores can be added to, loaded at the save step. */
  saveOptions: { id: number; name: string; games: number; players: number }[] =
    [];
  lastActivity: number;
  endedAt: number | null = null;

  private readonly players = new Map<string, Player>();
  private readonly kickedTokens = new Set<string>();
  private readonly answers: Map<string, Answer>[];
  private joinCounter = 0;

  constructor(init: GameInit) {
    if (init.questions.length === 0) {
      throw new GameError('NO_QUESTIONS', 'This quizz has no questions.');
    }
    this.code = init.code;
    this.sessionId = init.sessionId;
    this.quizzId = init.quizzId;
    this.ownerId = init.ownerId;
    this.title = init.title;
    this.locale = init.locale;
    this.mediaToken = init.mediaToken;
    this.questions = init.questions;
    this.answers = init.questions.map(() => new Map());
    this.lastActivity = init.now;
  }

  get question(): GameQuestion | null {
    // at(-1) would return the last question: guard the "no question yet" case.
    return this.index >= 0 ? (this.questions.at(this.index) ?? null) : null;
  }

  get isLastQuestion(): boolean {
    return this.index === this.questions.length - 1;
  }

  get hostConnected(): boolean {
    return this.hostSocketId !== null;
  }

  /** Players in join order (kicked players are gone). */
  listPlayers(): Player[] {
    return [...this.players.values()].sort((a, b) => a.joinOrder - b.joinOrder);
  }

  /** Players sorted by rank, then by pseudo. */
  ranking(): Player[] {
    return this.listPlayers().sort(
      (a, b) => a.rank - b.rank || a.pseudo.localeCompare(b.pseudo),
    );
  }

  getPlayer(id: string): Player | undefined {
    return this.players.get(id);
  }

  findPlayerBySocket(socketId: string): Player | undefined {
    return this.listPlayers().find((p) => p.socketId === socketId);
  }

  hasPseudo(key: string): boolean {
    return this.listPlayers().some((p) => p.key === key);
  }

  answerOf(playerId: string, index = this.index): Answer | undefined {
    return this.answers.at(index)?.get(playerId);
  }

  /**
   * Players who found the right answer of a question, best first
   * (most points, then fastest).
   */
  questionRanking(
    index = this.index,
  ): { player: Player; points: number; timeMs: number }[] {
    const answers = this.answers.at(index);
    if (!answers) return [];
    return [...answers.entries()]
      .filter(([id, a]) => a.correct && this.players.has(id))
      .map(([id, a]) => ({
        player: this.players.get(id) as Player,
        points: a.points,
        timeMs: a.at - this.openedAt,
      }))
      .sort((a, b) => b.points - a.points || a.timeMs - b.timeMs);
  }

  /** Players who answered wrong, fastest first (the host may tease them). */
  questionMisses(
    index = this.index,
  ): { player: Player; choiceId: number; timeMs: number }[] {
    const answers = this.answers.at(index);
    if (!answers) return [];
    return [...answers.entries()]
      .filter(([id, a]) => !a.correct && this.players.has(id))
      .map(([id, a]) => ({
        player: this.players.get(id) as Player,
        choiceId: a.choiceId,
        timeMs: a.at - this.openedAt,
      }))
      .sort((a, b) => a.timeMs - b.timeMs);
  }

  answeredCount(index = this.index): number {
    const answers = this.answers.at(index);
    if (!answers) return 0;
    return [...answers.keys()].filter((id) => this.players.has(id)).length;
  }

  /** Number of answers per choice of a question (kicked players excluded). */
  distribution(index = this.index): { choiceId: number; count: number }[] {
    const question = this.questions.at(index);
    const answers = this.answers.at(index);
    if (!question || !answers) return [];
    return question.choices.map((choice) => ({
      choiceId: choice.id,
      count: [...answers.entries()].filter(
        ([id, a]) => a.choiceId === choice.id && this.players.has(id),
      ).length,
    }));
  }

  // ---- players ----

  /** Adds a player. `pseudo` must already be normalized and checked elsewhere. */
  addPlayer(pseudo: string, ip: string, now: number): Player {
    if (['podium', 'save', 'ended'].includes(this.phase)) {
      throw new GameError('GAME_OVER', 'This game is over.');
    }
    if (this.players.size >= MAX_PLAYERS) {
      throw new GameError('GAME_FULL', 'This game is full.');
    }
    const key = pseudoKey(pseudo);
    if (this.hasPseudo(key)) {
      throw new GameError('PSEUDO_TAKEN', 'This pseudo is already taken.');
    }
    const player: Player = {
      id: randomUUID(),
      token: randomBytes(24).toString('hex'),
      pseudo,
      key,
      ip,
      socketId: null,
      connected: false,
      joinOrder: this.joinCounter++,
      score: 0,
      prevScore: 0,
      rank: 0,
      prevRank: 0,
      last: null,
    };
    this.players.set(player.id, player);
    this.updateRanks();
    player.prevRank = player.rank;
    this.lastActivity = now;
    return player;
  }

  /** Finds the player owning `token`, to reconnect them. */
  resume(token: string, now: number): Player {
    if (this.kickedTokens.has(token)) {
      throw new GameError('KICKED', 'You were removed from this game.');
    }
    const player = this.listPlayers().find((p) => p.token === token);
    if (!player) {
      throw new GameError('UNKNOWN_PLAYER', 'Unknown player.');
    }
    this.lastActivity = now;
    return player;
  }

  connectPlayer(player: Player, socketId: string): void {
    player.socketId = socketId;
    player.connected = true;
  }

  disconnectPlayer(player: Player): void {
    player.socketId = null;
    player.connected = false;
  }

  kick(playerId: string, now: number): Player {
    if (this.phase === 'ended') {
      throw new GameError('GAME_OVER', 'This game is over.');
    }
    const player = this.players.get(playerId);
    if (!player) {
      throw new GameError('UNKNOWN_PLAYER', 'Unknown player.');
    }
    this.players.delete(playerId);
    this.kickedTokens.add(player.token);
    this.updateRanks();
    this.lastActivity = now;
    return player;
  }

  // ---- answers ----

  answer(
    playerId: string,
    questionIndex: number,
    choiceId: number,
    now: number,
  ): void {
    const player = this.players.get(playerId);
    if (!player) {
      throw new GameError('UNKNOWN_PLAYER', 'Unknown player.');
    }
    if (this.phase !== 'question' || questionIndex !== this.index) {
      throw new GameError('ANSWERS_CLOSED', 'Answers are closed.');
    }
    const answers = this.answers.at(this.index);
    if (!answers || answers.has(playerId)) {
      throw new GameError('ALREADY_ANSWERED', 'You already answered.');
    }
    const choice = this.question?.choices.find((c) => c.id === choiceId);
    if (!choice) {
      throw new GameError('UNKNOWN_CHOICE', 'Unknown choice.');
    }
    answers.set(playerId, {
      choiceId,
      correct: choice.correct,
      points: choice.correct ? pointsFor(now - this.openedAt) : 0,
      at: now,
    });
    this.lastActivity = now;
  }

  // ---- flow ----

  /** The host's "Continue" button. */
  advance(now: number): void {
    switch (this.phase) {
      case 'lobby':
        if (this.players.size === 0) {
          throw new GameError('NO_PLAYERS', 'Nobody has joined yet.');
        }
        this.startQuestion(0, now);
        break;
      case 'listening':
        this.openAnswers(now);
        break;
      case 'question':
        this.closeQuestion();
        break;
      case 'reveal':
        // After the last question the podium comes straight away.
        this.phase = this.isLastQuestion ? 'podium' : 'questionRanking';
        break;
      case 'questionRanking':
        this.phase = 'scoreboard';
        break;
      case 'scoreboard':
        this.startQuestion(this.index + 1, now);
        break;
      case 'podium':
        this.phase = 'save';
        break;
      case 'save':
        throw new GameError(
          'SAVE_REQUIRED',
          'Choose where to save the scores.',
        );
      case 'ended':
        throw new GameError('GAME_OVER', 'This game is over.');
    }
    this.lastActivity = now;
  }

  /** Called once the scores were saved (or not) at the end. */
  end(now: number): void {
    this.phase = 'ended';
    this.endedAt = now;
    this.lastActivity = now;
  }

  private startQuestion(index: number, now: number): void {
    this.index = index;
    const question = this.questions.at(index);
    const listens =
      question?.listenFirst &&
      (question.media?.type === 'audio' || question.media?.type === 'video');
    if (listens) {
      this.phase = 'listening';
    } else {
      this.openAnswers(now);
    }
  }

  private openAnswers(now: number): void {
    this.phase = 'question';
    this.openedAt = now;
  }

  private closeQuestion(): void {
    for (const player of this.players.values()) {
      const answer = this.answerOf(player.id);
      player.prevScore = player.score;
      player.prevRank = player.rank;
      player.score += answer?.points ?? 0;
      player.last = {
        answered: !!answer,
        correct: !!answer?.correct,
        points: answer?.points ?? 0,
      };
    }
    this.updateRanks();
    this.phase = 'reveal';
  }

  private updateRanks(): void {
    const ranks = rankScores([...this.players.values()]);
    for (const [player, rank] of ranks) player.rank = rank;
  }
}
