export type Phase =
  | 'lobby'
  | 'listening'
  | 'question'
  | 'reveal'
  | 'questionRanking'
  | 'scoreboard'
  | 'podium'
  | 'save'
  | 'ended';

export type MediaType = 'image' | 'audio' | 'video';

export interface GameChoice {
  id: number;
  text: string;
  correct: boolean;
}

export interface GameMedia {
  type: MediaType;
  /** Absolute path of the file on disk. Never sent to any client. */
  path: string;
}

export interface GameQuestion {
  id: number;
  text: string;
  choices: GameChoice[];
  media: GameMedia | null;
  listenFirst: boolean;
  progressiveImage: boolean;
}

export interface Player {
  /** Public id, used by the host to kick. */
  id: string;
  /** Secret, kept by the player's browser to resume. */
  token: string;
  pseudo: string;
  /** Lower-case pseudo, used to compare pseudos. */
  key: string;
  ip: string;
  socketId: string | null;
  connected: boolean;
  joinOrder: number;
  score: number;
  prevScore: number;
  rank: number;
  prevRank: number;
  /** Result of the last closed question. */
  last: { answered: boolean; correct: boolean; points: number } | null;
}

export interface Answer {
  choiceId: number;
  correct: boolean;
  points: number;
  at: number;
}

export interface GameInit {
  code: string;
  sessionId: number;
  quizzId: number;
  ownerId: number;
  title: string;
  locale: string;
  mediaToken: string;
  questions: GameQuestion[];
  now: number;
}

export class GameError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
