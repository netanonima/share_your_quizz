// Mirrors backend/src/game/game-views.ts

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

export interface MediaView {
  type: MediaType;
  url: string;
}

export interface HostView {
  role: 'host';
  phase: Phase;
  code: string;
  title: string;
  locale: string;
  joinPath: string;
  questionCount: number;
  /** Current question, -1 before the first one. */
  questionIndex: number;
  players: { id: string; pseudo: string; connected: boolean }[];
  question: {
    index: number;
    text: string;
    choices: { id: number; text: string; correct?: boolean }[];
    choicesVisible: boolean;
    media: MediaView | null;
    progressiveImage: boolean;
    openSinceMs: number | null;
    answeredCount: number;
  } | null;
  distribution: { choiceId: number; count: number }[] | null;
  questionRanking:
    | { id: string; pseudo: string; points: number; rank: number; timeMs: number }[]
    | null;
  questionMisses:
    | { id: string; pseudo: string; choiceIndex: number; choiceText: string; timeMs: number }[]
    | null;
  questionCounts: { right: number; wrong: number } | null;
  scoreboard:
    | {
        id: string;
        pseudo: string;
        prevScore: number;
        score: number;
        gain: number;
        prevRank: number;
        rank: number;
      }[]
    | null;
  ranking: { id: string; pseudo: string; score: number; rank: number }[] | null;
  leaderboards: { id: number; name: string; games: number; players: number }[] | null;
  preload: MediaView | null;
}

export interface PlayerView {
  role: 'player';
  phase: Phase;
  playerId: string;
  pseudo: string;
  title: string;
  questionCount: number;
  questionIndex: number;
  hostConnected: boolean;
  question: {
    index: number;
    text: string;
    choices: { id: number; text: string }[] | null;
    answered: boolean;
    answeredChoiceId: number | null;
  } | null;
  result: {
    answered: boolean;
    correct: boolean;
    points: number;
    /** Null after the last question: the ranking is revealed on the main screen. */
    standing: {
      score: number;
      rank: number;
      prevRank: number;
      total: number;
    } | null;
  } | null;
  final: {
    rank: number;
    score: number;
    total: number;
    top: { pseudo: string; score: number; rank: number }[];
  } | null;
}

export interface GameErrorEvent {
  code: string;
  message: string;
}
