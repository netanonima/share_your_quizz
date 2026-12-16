export interface Quizz {
  id: number;
  quizz: string;
  created_on: Date;
  modified_on: Date | null;
  param_shuffle_questions: boolean;
  param_shuffle_choices: boolean;
  /** Number of questions, sent by GET /quizzs. */
  questions_count?: number;
  /** Number of leaderboards, sent by GET /quizzs. */
  leaderboards_count?: number;
}
