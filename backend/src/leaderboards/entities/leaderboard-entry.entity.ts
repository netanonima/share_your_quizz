import {
  Column,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Quizz } from '../../quizzs/entities/quizz.entity';
import { Leaderboard } from './leaderboard.entity';

/** One player of one game, added to a leaderboard. */
@Entity()
// A pseudo belongs to one player per quizz, across all its leaderboards.
@Index('UQ_leaderboard_entry_pseudo', ['quizz', 'pseudo_key'], {
  unique: true,
})
export class LeaderboardEntry {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Leaderboard, (board) => board.entries, {
    onDelete: 'CASCADE',
    nullable: false,
  })
  leaderboard: Leaderboard;

  /** Copied from the leaderboard, for the pseudo rule. */
  @ManyToOne(() => Quizz, { onDelete: 'CASCADE', nullable: false })
  quizz: Quizz;

  @Column({ length: 20 })
  pseudo: string;

  /** Lower-case pseudo. */
  @Column({ length: 20 })
  pseudo_key: string;

  @Column()
  score: number;

  @Column()
  played_on: Date;

  /** The game (session) the score comes from. */
  @Column({ nullable: true })
  session_id: number;

  /** Player's IP when they joined (IPv4 or IPv6). */
  @Column({ length: 45, default: '' })
  ip: string;
}
