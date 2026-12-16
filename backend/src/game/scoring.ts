/** Full points while answers arrive within this delay (slow phones, slow networks). */
export const GRACE_MS = 2_000;
/** From then on, points go down steadily until this delay... */
export const DECAY_END_MS = 20_000;
export const MAX_POINTS = 1000;
/** ...and stay at this floor afterwards. */
export const MIN_POINTS = 500;

/** Points for a correct answer given `elapsedMs` after the choices were shown. */
export function pointsFor(elapsedMs: number): number {
  if (elapsedMs <= GRACE_MS) return MAX_POINTS;
  if (elapsedMs >= DECAY_END_MS) return MIN_POINTS;
  const ratio = (elapsedMs - GRACE_MS) / (DECAY_END_MS - GRACE_MS);
  return Math.round(MAX_POINTS - (MAX_POINTS - MIN_POINTS) * ratio);
}

/** Competition ranking: equal scores share a rank (1, 1, 3...). */
export function rankScores<T extends { score: number }>(
  items: T[],
): Map<T, number> {
  const sorted = [...items].sort((a, b) => b.score - a.score);
  const ranks = new Map<T, number>();
  sorted.forEach((item, i) => {
    const previous = sorted.at(i - 1);
    const rank =
      i > 0 && previous && previous.score === item.score
        ? (ranks.get(previous) ?? i + 1)
        : i + 1;
    ranks.set(item, rank);
  });
  return ranks;
}
