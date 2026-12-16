import { Game, normalizePseudo } from './game';
import { hostView, playerView } from './game-views';
import { GameQuestion } from './game.types';
import { pointsFor, rankScores } from './scoring';

const T0 = 1_000_000;

function question(id: number, extra: Partial<GameQuestion> = {}): GameQuestion {
  return {
    id,
    text: `Question ${id}`,
    choices: [
      { id: id * 10 + 1, text: 'Right', correct: true },
      { id: id * 10 + 2, text: 'Wrong', correct: false },
    ],
    media: null,
    listenFirst: false,
    progressiveImage: false,
    ...extra,
  };
}

function newGame(questions = [question(1), question(2)]): Game {
  return new Game({
    code: 'ABC234',
    sessionId: 7,
    quizzId: 3,
    ownerId: 1,
    title: 'Test quizz',
    locale: 'fr',
    mediaToken: 'tok',
    questions,
    now: T0,
  });
}

function errorCode(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e) {
    return (e as { code?: string }).code;
  }
  return undefined;
}

describe('scoring', () => {
  it('keeps full points during the 2 s grace period', () => {
    expect(pointsFor(0)).toBe(1000);
    expect(pointsFor(2000)).toBe(1000);
  });

  it('goes down steadily to 500 at 20 s, then stays there', () => {
    expect(pointsFor(11_000)).toBe(750);
    expect(pointsFor(20_000)).toBe(500);
    expect(pointsFor(600_000)).toBe(500);
  });

  it('gives equal scores the same rank', () => {
    const a = { score: 10 },
      b = { score: 10 },
      c = { score: 5 };
    const ranks = rankScores([c, a, b]);
    expect([ranks.get(a), ranks.get(b), ranks.get(c)]).toEqual([1, 1, 3]);
  });
});

describe('pseudos', () => {
  it('trims and collapses spaces', () => {
    expect(normalizePseudo('  Léa   B ')).toBe('Léa B');
  });

  it('rejects too short or too long pseudos', () => {
    expect(normalizePseudo('a')).toBeNull();
    expect(normalizePseudo('x'.repeat(21))).toBeNull();
  });

  it('refuses a pseudo already in the game, whatever the accents', () => {
    const game = newGame();
    game.addPlayer('Léa', '1.1.1.1', T0);
    expect(errorCode(() => game.addPlayer('lea', '1.1.1.2', T0))).toBe(
      'PSEUDO_TAKEN',
    );
  });

  it('refuses a pseudo already in the game, whatever the case', () => {
    const game = newGame();
    game.addPlayer('Marco', '1.1.1.1', T0);
    expect(errorCode(() => game.addPlayer('MARCO', '1.1.1.2', T0))).toBe(
      'PSEUDO_TAKEN',
    );
  });
});

describe('a game', () => {
  it('cannot start without players', () => {
    expect(errorCode(() => newGame().advance(T0))).toBe('NO_PLAYERS');
  });

  it('goes through every phase and scores answers', () => {
    const game = newGame();
    const lea = game.addPlayer('Léa', 'ip', T0);
    const tom = game.addPlayer('Tom', 'ip', T0);

    game.advance(T0); // lobby -> question 1
    expect(game.phase).toBe('question');
    game.answer(lea.id, 0, 11, T0 + 1000); // right, within grace
    game.answer(tom.id, 0, 12, T0 + 1500); // wrong
    game.advance(T0 + 5000); // -> reveal
    expect(game.phase).toBe('reveal');
    expect(lea.score).toBe(1000);
    expect(tom.score).toBe(0);
    expect(game.distribution()).toEqual([
      { choiceId: 11, count: 1 },
      { choiceId: 12, count: 1 },
    ]);

    game.advance(T0 + 6000); // -> question ranking
    expect(game.phase).toBe('questionRanking');
    expect(
      hostView(game, T0).questionRanking?.map((r) => [r.pseudo, r.points]),
    ).toEqual([['Léa', 1000]]);
    expect(hostView(game, T0).questionMisses).toEqual([
      {
        id: tom.id,
        pseudo: 'Tom',
        choiceIndex: 1,
        choiceText: 'Wrong',
        timeMs: 1500,
      },
    ]);
    expect(hostView(game, T0).questionCounts).toEqual({ right: 1, wrong: 1 });
    game.advance(T0 + 7000); // -> general ranking
    expect(game.phase).toBe('scoreboard');
    game.advance(T0 + 10_000); // -> question 2
    game.answer(tom.id, 1, 21, T0 + 10_000 + 11_000); // right, 11 s later
    game.advance(T0 + 30_000); // -> reveal
    expect(tom.score).toBe(750);
    expect(tom.prevRank).toBe(2);
    expect(lea.rank).toBe(1);

    game.advance(T0 + 31_000); // last question -> podium, no rankings
    expect(game.phase).toBe('podium');
    expect(game.phase).toBe('podium');
    game.advance(T0 + 32_000); // -> save
    expect(errorCode(() => game.advance(T0 + 33_000))).toBe('SAVE_REQUIRED');
    game.end(T0 + 34_000);
    expect(game.phase).toBe('ended');
  });

  it('accepts one answer per player, only while answers are open', () => {
    const game = newGame();
    const lea = game.addPlayer('Léa', 'ip', T0);
    expect(errorCode(() => game.answer(lea.id, 0, 11, T0))).toBe(
      'ANSWERS_CLOSED',
    );
    game.advance(T0);
    game.answer(lea.id, 0, 12, T0 + 100);
    expect(errorCode(() => game.answer(lea.id, 0, 11, T0 + 200))).toBe(
      'ALREADY_ANSWERED',
    );
    expect(errorCode(() => game.answer(lea.id, 1, 21, T0 + 200))).toBe(
      'ANSWERS_CLOSED',
    );
    game.advance(T0 + 300);
    expect(lea.score).toBe(0);
  });

  it('lets a player join during the game with 0 points', () => {
    const game = newGame();
    game.addPlayer('Léa', 'ip', T0);
    game.advance(T0);
    const late = game.addPlayer('Late', 'ip', T0 + 100);
    game.answer(late.id, 0, 11, T0 + 200);
    game.advance(T0 + 300);
    expect(late.score).toBe(1000);
  });

  it('refuses new players once the podium is shown', () => {
    const game = newGame([question(1)]);
    game.addPlayer('Léa', 'ip', T0);
    game.advance(T0);
    game.advance(T0);
    game.advance(T0);
    expect(game.phase).toBe('podium');
    expect(errorCode(() => game.addPlayer('Late', 'ip', T0))).toBe('GAME_OVER');
  });

  it('removes a kicked player and refuses their token', () => {
    const game = newGame();
    const lea = game.addPlayer('Léa', 'ip', T0);
    game.kick(lea.id, T0);
    expect(game.listPlayers()).toHaveLength(0);
    expect(errorCode(() => game.resume(lea.token, T0))).toBe('KICKED');
  });

  it('waits for the host before showing the choices when listening first', () => {
    const game = newGame([
      question(1, {
        listenFirst: true,
        media: { type: 'audio', path: '/m/a.mp3' },
      }),
    ]);
    const lea = game.addPlayer('Léa', 'ip', T0);
    game.advance(T0);
    expect(game.phase).toBe('listening');
    expect(playerView(game, lea).question?.choices).toBeNull();
    game.advance(T0 + 30_000); // show the choices: time starts now
    game.answer(lea.id, 0, 11, T0 + 31_000);
    game.advance(T0 + 32_000);
    expect(lea.score).toBe(1000);
  });

  it('ignores the listen-first option on questions without sound', () => {
    const game = newGame([question(1, { listenFirst: true })]);
    game.addPlayer('Léa', 'ip', T0);
    game.advance(T0);
    expect(game.phase).toBe('question');
  });
});

describe('views', () => {
  it('never sends the right answer before the question is closed', () => {
    const game = newGame();
    const lea = game.addPlayer('Léa', 'ip', T0);
    game.advance(T0);
    const host = hostView(game, T0);
    expect(host.question?.choices.every((c) => c.correct === undefined)).toBe(
      true,
    );
    expect(JSON.stringify(playerView(game, lea))).not.toContain('correct');
    game.advance(T0 + 1000);
    expect(hostView(game, T0).question?.choices.at(0)?.correct).toBe(true);
  });

  it('gives the host the media url and keeps the file path private', () => {
    const game = newGame([
      question(1, { media: { type: 'video', path: '/secret/v.mp4' } }),
    ]);
    game.addPlayer('Léa', 'ip', T0);
    game.advance(T0);
    const view = hostView(game, T0);
    expect(view.question?.media?.url).toBe('/game/ABC234/media/0?t=tok');
    expect(JSON.stringify(view)).not.toContain('/secret/');
  });

  it('gives each player their own result after a question', () => {
    const game = newGame();
    const lea = game.addPlayer('Léa', 'ip', T0);
    const tom = game.addPlayer('Tom', 'ip', T0);
    game.advance(T0);
    game.answer(lea.id, 0, 11, T0 + 100);
    game.advance(T0 + 200);
    expect(playerView(game, lea).result).toMatchObject({
      correct: true,
      points: 1000,
      standing: { rank: 1, total: 2 },
    });
    expect(playerView(game, tom).result).toMatchObject({
      answered: false,
      points: 0,
      standing: { rank: 2 },
    });
  });

  it('keeps the final ranking off the phones until the podium was shown', () => {
    const game = newGame([question(1)]);
    const lea = game.addPlayer('Léa', 'ip', T0);
    game.advance(T0);
    game.answer(lea.id, 0, 11, T0 + 100);
    game.advance(T0 + 200); // reveal of the last question
    expect(playerView(game, lea).result).toMatchObject({
      correct: true,
      points: 1000,
      standing: null,
    });
    expect(JSON.stringify(playerView(game, lea))).not.toContain('"rank"');
    game.advance(T0 + 300); // podium on the TV
    expect(playerView(game, lea).final).toBeNull();
    expect(hostView(game, T0).ranking?.at(0)?.pseudo).toBe('Léa');
    game.advance(T0 + 400); // save step: now the phones may know
    expect(playerView(game, lea).final).toMatchObject({ rank: 1, score: 1000 });
  });
});
