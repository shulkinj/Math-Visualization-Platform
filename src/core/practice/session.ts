import type { AnyPractice, Checked } from "./types";

/** Problems in a set that someone chooses for themself. The same number a teacher's homework starts from. */
export const SET_SIZE = 6;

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

/** The first problem still to do, or `count` when there are none. */
export function firstOpen(s: SetProgress): number {
  for (let i = 0; i < s.count; i++) if (!isOver(s, i)) return i;
  return s.count;
}

/**
 * Records an answer to any problem, not just the current one. The server uses this: answers can arrive late or from
 * two devices. The same rules decide what counts, so the page and the server always agree.
 */
export function applyAnswer(
  s: SetProgress,
  index: number,
  response: unknown,
  checked: Checked,
  hints: number,
): SetProgress {
  const at = { ...applyHints(s, index, hints), index };
  return { ...recordAttempt(at, index, response, checked), index: s.index };
}

/** Notes hints taken. The number only goes up, and not once the problem is over. */
export const applyHints = (s: SetProgress, index: number, hints: number): SetProgress =>
  isOver(s, index) ? s : { ...s, hints: s.hints.map((h, i) => (i === index ? Math.max(h, hints) : h)) };

export function totalsOf(s: SetProgress) {
  const all = Array.from({ length: s.count }, (_, i) => i);
  const outcomes = all.map((i) => outcomeAt(s, i));
  const times = (...which: Outcome[]) => outcomes.filter((o) => which.includes(o)).length;
  return {
    count: s.count,
    done: s.count - times("open"),
    correct: times("first", "later"),
    firstTry: times("first"),
    longWay: all.filter((i) => tookLongWay(s, i)).length,
    answers: s.attempts.length,
    hintsUsed: s.hints.reduce((a, b) => a + b, 0),
  };
}

/** Checks an answer in the browser the way the server will, after the same trip through JSON. */
export function checkHere(practice: AnyPractice, problem: unknown, raw: unknown): Checked {
  const response: unknown = practice.parseResponse(JSON.parse(JSON.stringify(raw)));
  if (response === null) throw new Error("The activity sent something that isn't a response");
  return practice.check(problem, response);
}
