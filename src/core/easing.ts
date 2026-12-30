// Plain functions with no animation library behind them, so thumbnails on the home page can use them.

/** Manim's default rate function, `smooth`: a normalized sigmoid that eases in and out. */
export function smooth(t: number, inflection = 10): number {
  const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
  const error = sigmoid(-inflection / 2);
  const v = (sigmoid(inflection * (t - 0.5)) - error) / (1 - 2 * error);
  return Math.min(1, Math.max(0, v));
}

/** Progress from 0 to 1 while `t` goes from `from` to `to`, eased. For playing steps one after another. */
export const during = (t: number, from: number, to: number) =>
  smooth(Math.min(1, Math.max(0, (t - from) / (to - from))));

/** Manim's `there_and_back`: goes 0 → 1 → 0. */
export const thereAndBack = (t: number) => smooth(t < 0.5 ? 2 * t : 2 * (1 - t));

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
