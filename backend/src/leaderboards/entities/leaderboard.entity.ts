import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Quizz } from '../../quizzs/entities/quizz.entity';
import { LeaderboardEntry } from './leaderboard-entry.entity';

/** Scores of one or more finished games of a quizz, added up. */
@Entity()
export class Leaderboard {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Quizz, (quizz) => quizz.leaderboards, {
    onDelete: 'CASCADE',
    nullable: false,
  })
  quizz: Quizz;

  @Column({ length: 80 })
  name: string;

  @CreateDateColumn()
  created_on: Date;

  @OneToMany(() => LeaderboardEntry, (entry) => entry.leaderboard)
  entries: LeaderboardEntry[];
}
