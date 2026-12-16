import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Quizz } from '../quizzs/entities/quizz.entity';
import { User } from '../users/entities/user.entity';
import { LeaderboardEntry } from './entities/leaderboard-entry.entity';
import { Leaderboard } from './entities/leaderboard.entity';

export interface LeaderboardSummary {
  id: number;
  name: string;
  created_on: Date;
  games: number;
  players: number;
}

export interface ScoreToSave {
  pseudo: string;
  pseudoKey: string;
  score: number;
  ip: string;
}

export type SaveTarget =
  { mode: 'existing'; leaderboardId: number } | { mode: 'new'; name: string };

@Injectable()
export class LeaderboardsService {
  constructor(
    @InjectRepository(Leaderboard)
    private readonly boards: Repository<Leaderboard>,
    @InjectRepository(LeaderboardEntry)
    private readonly entries: Repository<LeaderboardEntry>,
    @InjectRepository(Quizz)
    private readonly quizzs: Repository<Quizz>,
    private readonly dataSource: DataSource,
  ) {}

  /** The leaderboards of a quizz, with how many games and players each. */
  async listForQuizz(quizzId: number): Promise<LeaderboardSummary[]> {
    const rows = await this.boards
      .createQueryBuilder('b')
      .leftJoin('b.entries', 'e')
      .select('b.id', 'id')
      .addSelect('b.name', 'name')
      .addSelect('b.created_on', 'created_on')
      .addSelect('COUNT(DISTINCT e.session_id)', 'games')
      .addSelect('COUNT(e.id)', 'players')
      .where('b.quizzId = :quizzId', { quizzId })
      .groupBy('b.id')
      .orderBy('b.created_on', 'DESC')
      .getRawMany<{
        id: number;
        name: string;
        created_on: Date;
        games: string;
        players: string;
      }>();
    return rows.map((r) => ({
      id: Number(r.id),
      name: r.name,
      created_on: r.created_on,
      games: Number(r.games),
      players: Number(r.players),
    }));
  }

  /** For the owner of the quizz only. */
  async listForOwner(quizzId: number, user: User) {
    const quizz = await this.ownedQuizz(quizzId, user);
    return {
      quizz: { id: quizz.id, quizz: quizz.quizz },
      leaderboards: await this.listForQuizz(quizz.id),
    };
  }

  /** A leaderboard and its players, best score first. */
  async findOne(id: number, user: User) {
    const board = await this.ownedBoard(id, user);
    const entries = await this.entries.find({
      where: { leaderboard: { id: board.id } },
      order: { score: 'DESC', pseudo: 'ASC' },
    });
    let rank = 0;
    let previous: number | null = null;
    return {
      id: board.id,
      name: board.name,
      created_on: board.created_on,
      quizz: { id: board.quizz.id, quizz: board.quizz.quizz },
      entries: entries.map((e, i) => {
        if (e.score !== previous) rank = i + 1;
        previous = e.score;
        return {
          rank,
          pseudo: e.pseudo,
          score: e.score,
          played_on: e.played_on,
        };
      }),
    };
  }

  async remove(id: number, user: User): Promise<void> {
    const board = await this.ownedBoard(id, user);
    await this.boards.delete({ id: board.id });
  }

  /** Is this pseudo already in a leaderboard of the quizz? */
  async isPseudoTaken(quizzId: number, pseudoKey: string): Promise<boolean> {
    return this.entries.exists({
      where: { quizz: { id: quizzId }, pseudo_key: pseudoKey },
    });
  }

  /**
   * Adds the scores of a finished game to a leaderboard of its quizz
   * (an existing one, or a new one). All or nothing.
   */
  async saveScores(
    quizzId: number,
    sessionId: number,
    target: SaveTarget,
    scores: ScoreToSave[],
  ): Promise<Leaderboard> {
    return this.dataSource.transaction(async (manager) => {
      let board: Leaderboard | null;
      if (target.mode === 'existing') {
        board = await manager.findOne(Leaderboard, {
          where: { id: target.leaderboardId, quizz: { id: quizzId } },
        });
        if (!board) throw new NotFoundException('Leaderboard not found');
      } else {
        board = manager.create(Leaderboard, {
          name: target.name,
          quizz: { id: quizzId },
        });
        board = await manager.save(board);
      }
      const playedOn = new Date();
      await manager.insert(
        LeaderboardEntry,
        scores.map((s) => ({
          leaderboard: { id: board.id },
          quizz: { id: quizzId },
          pseudo: s.pseudo,
          pseudo_key: s.pseudoKey,
          score: s.score,
          played_on: playedOn,
          session_id: sessionId,
          ip: s.ip.slice(0, 45),
        })),
      );
      return board;
    });
  }

  private async ownedQuizz(quizzId: number, user: User): Promise<Quizz> {
    const quizz = await this.quizzs.findOne({
      where: { id: quizzId },
      relations: ['user'],
    });
    if (!quizz) throw new NotFoundException('Quizz not found');
    if (quizz.user?.id !== user.id) throw new ForbiddenException();
    return quizz;
  }

  private async ownedBoard(id: number, user: User): Promise<Leaderboard> {
    const board = await this.boards.findOne({
      where: { id },
      relations: ['quizz', 'quizz.user'],
    });
    if (!board) throw new NotFoundException('Leaderboard not found');
    if (board.quizz?.user?.id !== user.id) throw new ForbiddenException();
    return board;
  }
}
