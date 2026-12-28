import { shuffle } from "../math/random";
import type { Checked, MistakeWords } from "../practice";

/*
 * Spot the mistake, for any puzzle. `SpotSteps` in components/practice shows it, and this checks it. The puzzle makes
 * the steps, with exactly one wrong. Share out where it comes with `evenMix` from core/practice.
 */

/** Which step was wrong, from 0, and why: a key of the puzzle's reasons. */
export interface Spotted<R extends string = string> {
  step: number;
  reason: R;
}

/** Add these to the puzzle's `mistakes`. */
export const SPOT_MISTAKES = {
  "picked-a-correct-step": {
    teacher: "Picked a correct step as the mistake",
    student: "That step is fine. Check each step against the rules, one at a time.",
  },
  "misnamed-the-mistake": {
    teacher: "Found the wrong step, but not what went wrong",
    student: "You found the right step. Look again at what went wrong in it.",
  },
} as const satisfies Record<string, MistakeWords>;

const MOST_STEPS = 50;

/** Reads an answer sent by anyone at all, or null if it isn't one. */
export function parseSpotted<R extends string>(raw: unknown, reasons: Readonly<Record<R, string>>): Spotted<R> | null {
  const { step, reason } = (raw ?? {}) as Record<string, unknown>;
  if (!Number.isInteger(step) || (step as number) < 0 || (step as number) >= MOST_STEPS) return null;
  if (typeof reason !== "string" || !Object.hasOwn(reasons, reason)) return null;
  return { step: step as number, reason: reason as R };
}

/** Marks an answer. Work `truth` out from the problem's steps: never store it in the problem. */
export function checkSpotted<R extends string>(
  { step, reason }: Spotted<R>,
  truth: Spotted<R>,
  reasons: Readonly<Record<R, string>>,
): Omit<Checked, "skills"> {
  const detail = `Step ${step + 1}: “${reasons[reason]}”`;
  if (step !== truth.step) return { correct: false, detail, mistake: "picked-a-correct-step" };
  if (reason !== truth.reason) return { correct: false, detail, mistake: "misnamed-the-mistake" };
  return { correct: true, detail };
}

/**
 * The three reasons to choose from, in a random order. `arguable` lists any others that are true, even in a way, so
 * they're never offered as wrong. Null if that leaves too few.
 */
export function threeReasons<R extends string>(
  rand: () => number,
  truth: R,
  all: readonly R[],
  arguable: readonly R[] = [],
): R[] | null {
  const wrong = shuffle(
    rand,
    all.filter((r) => r !== truth && !arguable.includes(r)),
  ).slice(0, 2);
  return wrong.length < 2 ? null : shuffle(rand, [truth, ...wrong]);
}
