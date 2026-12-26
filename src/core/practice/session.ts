import type { Checked } from "./types";

/** One answer, as it will be saved. */
export interface Attempt {
  index: number;
  response: unknown;
  checked: Checked;
  /** 1 for the first answer to this problem. */
  tryNumber: number;
  /** Hints taken on this problem before answering. */
  hints: number;
}

/** A student's way through one set. Plain data, so it can be saved and picked up again. */
export interface SetProgress {
  count: number;
  /** Answers allowed for each problem, or null for no limit. */
  tries: number | null;
  index: number;
  hints: number[];
  attempts: Attempt[];
}

export const startSet = (count: number, tries: number | null): SetProgress => ({
  count,
  tries,
  index: 0,
  hints: Array.from({ length: count }, () => 0),
  attempts: [],
});

export const attemptsAt = (s: SetProgress, index: number) => s.attempts.filter((a) => a.index === index);

/** Finished with this problem: it's right, or there are no tries left. */
export function isOver(s: SetProgress, index: number): boolean {
  const mine = attemptsAt(s, index);
  return mine.some((a) => a.checked.correct) || (s.tries !== null && mine.length >= s.tries);
}

/** Right, but only the long way so far. Separate from the outcome, because it isn't a mistake. */
export function tookLongWay(s: SetProgress, index: number): boolean {
  const right = attemptsAt(s, index).filter((a) => a.checked.correct);
  return right.length > 0 && right.every((a) => a.checked.longWay);
}

export const isFinished = (s: SetProgress) => s.index >= s.count;

/**
 * Ignored once the problem is over, so a double click can't count twice. The exception is finding a shorter way after
 * a long one. Anything else tried then can't count against the student.
 */
export function recordAttempt(s: SetProgress, index: number, response: unknown, checked: Checked): SetProgress {
  if (index !== s.index || isFinished(s)) return s;
  const shorter = tookLongWay(s, index) && checked.correct && !checked.longWay;
  if (isOver(s, index) && !shorter) return s;
  const attempt = { index, response, checked, tryNumber: attemptsAt(s, index).length + 1, hints: s.hints[index] };
  return { ...s, attempts: [...s.attempts, attempt] };
}

export const takeHint = (s: SetProgress): SetProgress =>
  isFinished(s) || isOver(s, s.index) ? s : { ...s, hints: s.hints.map((h, i) => (i === s.index ? h + 1 : h)) };

export const nextProblem = (s: SetProgress): SetProgress =>
  !isFinished(s) && isOver(s, s.index) ? { ...s, index: s.index + 1 } : s;

/** "first": right straight away with no hint. "later": right after another try or a hint. */
export type Outcome = "first" | "later" | "missed" | "open";

export function outcomeAt(s: SetProgress, index: number): Outcome {
  const right = attemptsAt(s, index).find((a) => a.checked.correct);
  if (right) return right.tryNumber === 1 && right.hints === 0 ? "first" : "later";
  return isOver(s, index) ? "missed" : "open";
}

/** The mistakes made, and on how many problems. Repeating one on the same problem counts once. */
export function mistakesIn(s: SetProgress): { mistake: string; problems: number }[] {
  const where = new Map<string, Set<number>>();
  for (const { checked, index } of s.attempts)
    if (checked.mistake) where.set(checked.mistake, (where.get(checked.mistake) ?? new Set()).add(index));
  return [...where].map(([mistake, on]) => ({ mistake, problems: on.size })).sort((a, b) => b.problems - a.problems);
}
