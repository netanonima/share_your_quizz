import { Game } from './game';
import { GameQuestion, MediaType, Phase, Player } from './game.types';

/** How many lines the animated scoreboard shows between questions. */
export const SCOREBOARD_SIZE = 10;
/** And each column of the question ranking. */
export const QUESTION_RANKING_SIZE = 9;

export interface MediaView {
  type: MediaType;
  /** Relative to the backend URL. */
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
    /** Milliseconds since the choices were shown (progressive image timing). */
    openSinceMs: number | null;
    answeredCount: number;
  } | null;
  distribution: { choiceId: number; count: number }[] | null;
  /** Who found the right answer of the question just closed, best first. */
  questionRanking:
    | {
        id: string;
        pseudo: string;
        points: number;
        rank: number;
        timeMs: number;
      }[]
    | null;
  /** Who answered wrong, fastest first, with the answer they picked. */
  questionMisses:
    | {
        id: string;
        pseudo: string;
        choiceIndex: number;
        choiceText: string;
        timeMs: number;
      }[]
    | null;
  /** Totals, when the lists above are cut. */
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
  /** At the save step: the quizz's leaderboards. */
  leaderboards:
    { id: number; name: string; games: number; players: number }[] | null;
  /** Media of the next question, to preload during the scoreboard. */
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

const QUESTION_PHASES: Phase[] = ['listening', 'question', 'reveal'];
const END_PHASES: Phase[] = ['podium', 'save', 'ended'];
/** Phones get their final rank once the podium has been shown on the TV. */
const FINAL_PHASES: Phase[] = ['save', 'ended'];

function mediaView(game: Game, index: number): MediaView | null {
  const question = game.questions.at(index);
  if (index < 0 || !question?.media) return null;
  return {
    type: question.media.type,
    url: `/game/${game.code}/media/${index}?t=${game.mediaToken}`,
  };
}

function questionText(question: GameQuestion): string {
  return question.text;
}

export function hostView(game: Game, now: number): HostView {
  const question = game.question;
  const showQuestion = !!question && QUESTION_PHASES.includes(game.phase);
  const revealed = game.phase === 'reveal';
  const ranking = game.ranking();

  return {
    role: 'host',
    phase: game.phase,
    code: game.code,
    title: game.title,
    locale: game.locale,
    joinPath: `/${game.locale}/join/${game.code}`,
    questionCount: game.questions.length,
    questionIndex: game.index,
    players: game.listPlayers().map((p) => ({
      id: p.id,
      pseudo: p.pseudo,
      connected: p.connected,
    })),
    question:
      showQuestion && question
        ? {
            index: game.index,
            text: questionText(question),
            // The host screen is projected in front of the players:
            // the right answers are only sent once the question is closed.
            choices: question.choices.map((c) =>
              revealed
                ? { id: c.id, text: c.text, correct: c.correct }
                : { id: c.id, text: c.text },
            ),
            choicesVisible: game.phase !== 'listening',
            media: mediaView(game, game.index),
            progressiveImage:
              question.progressiveImage && question.media?.type === 'image',
            openSinceMs: game.phase === 'question' ? now - game.openedAt : null,
            answeredCount: game.answeredCount(),
          }
        : null,
    distribution: revealed ? game.distribution() : null,
    questionRanking:
      game.phase === 'questionRanking'
        ? game
            .questionRanking()
            .slice(0, QUESTION_RANKING_SIZE)
            .map((r, i) => ({
              id: r.player.id,
              pseudo: r.player.pseudo,
              points: r.points,
              rank: i + 1,
              timeMs: r.timeMs,
            }))
        : null,
    questionMisses:
      game.phase === 'questionRanking'
        ? game
            .questionMisses()
            .slice(0, QUESTION_RANKING_SIZE)
            .map((m) => {
              const choices = game.question?.choices ?? [];
              const choiceIndex = choices.findIndex((c) => c.id === m.choiceId);
              return {
                id: m.player.id,
                pseudo: m.player.pseudo,
                choiceIndex,
                choiceText: choices.at(choiceIndex)?.text ?? '',
                timeMs: m.timeMs,
              };
            })
        : null,
    questionCounts:
      game.phase === 'questionRanking'
        ? {
            right: game.questionRanking().length,
            wrong: game.questionMisses().length,
          }
        : null,
    scoreboard:
      game.phase === 'scoreboard'
        ? ranking.slice(0, SCOREBOARD_SIZE).map((p) => ({
            id: p.id,
            pseudo: p.pseudo,
            prevScore: p.prevScore,
            score: p.score,
            gain: p.score - p.prevScore,
            prevRank: p.prevRank,
            rank: p.rank,
          }))
        : null,
    ranking: END_PHASES.includes(game.phase)
      ? ranking.map((p) => ({
          id: p.id,
          pseudo: p.pseudo,
          score: p.score,
          rank: p.rank,
        }))
      : null,
    leaderboards: game.phase === 'save' ? game.saveOptions : null,
    preload:
      game.phase === 'scoreboard' || game.phase === 'lobby'
        ? mediaView(game, game.index + 1)
        : null,
  };
}

export function playerView(game: Game, player: Player): PlayerView {
  const question = game.question;
  const total = game.listPlayers().length;
  const showQuestion =
    !!question && (game.phase === 'listening' || game.phase === 'question');
  const answer = game.answerOf(player.id);
  const showResult = ['reveal', 'questionRanking', 'scoreboard'].includes(
    game.phase,
  );

  return {
    role: 'player',
    phase: game.phase,
    playerId: player.id,
    pseudo: player.pseudo,
    title: game.title,
    questionCount: game.questions.length,
    questionIndex: game.index,
    hostConnected: game.hostConnected,
    question:
      showQuestion && question
        ? {
            index: game.index,
            text: question.text,
            choices:
              game.phase === 'question'
                ? question.choices.map((c) => ({ id: c.id, text: c.text }))
                : null,
            answered: !!answer,
            answeredChoiceId: answer?.choiceId ?? null,
          }
        : null,
    result: showResult
      ? {
          answered: player.last?.answered ?? false,
          correct: player.last?.correct ?? false,
          points: player.last?.points ?? 0,
          // Keep the suspense: no ranking on the phones after the last question.
          standing: game.isLastQuestion
            ? null
            : {
                score: player.score,
                rank: player.rank,
                prevRank: player.prevRank,
                total,
              },
        }
      : null,
    final: FINAL_PHASES.includes(game.phase)
      ? {
          rank: player.rank,
          score: player.score,
          total,
          top: game
            .ranking()
            .slice(0, 3)
            .map((p) => ({ pseudo: p.pseudo, score: p.score, rank: p.rank })),
        }
      : null,
  };
}
