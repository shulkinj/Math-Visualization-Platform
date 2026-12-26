import type { SkillId } from "./skills";

/** What the checker decided about one answer. */
export interface Checked {
  correct: boolean;
  /** The skills this problem gives evidence about. */
  skills: SkillId[];
  /**
   * Right, but with clearly more steps than it needed. It still counts as right: this only says the student is
   * working toward mastering the skill. Each activity decides how much longer is worth pointing out.
   */
  longWay?: true;
  /** A recognizable error, when there is one: a key of the activity's `mistakes`. */
  mistake?: string;
  /** What the student did, in words a teacher can read. */
  detail?: string;
}

export interface MistakeWords {
  /** For the teacher's reports: "Added the tops and the bottoms". */
  teacher: string;
  /** A nudge for the student, without the answer. Leave out when the activity explains it on screen itself. */
  student?: string;
}

export interface PracticeLevel {
  id: number;
  label: string;
}

/** A different way to work on the same levels, given to a student separately. */
export interface PracticeMode {
  id: string;
  label: string;
  /** What students do in it, for the teacher choosing one. */
  about: string;
}

export interface GenerateInput {
  seed: number;
  /** A mode's id, for an activity that has modes. Its first mode is used otherwise. */
  mode?: string;
  /** A level's id. */
  level: number;
  count: number;
  /** The activity's settings, as a share link holds them. Most activities can ignore these. */
  params?: Record<string, unknown>;
}

/**
 * How an activity becomes assignable: the default export of src/visualizations/<id>/practice.ts.
 * Pure: no React, no DOM, no clock and no unseeded chance, because the server runs the same code.
 * Problems and responses are stored, so both must survive JSON.
 */
export interface PracticeModule<P = unknown, R = unknown> {
  skills: readonly SkillId[];
  levels: readonly PracticeLevel[];
  /** Easiest first. Every mode offers every level. Leave out when there's only one way to practise. */
  modes?: readonly PracticeMode[];
  /** Answers allowed for each problem. Null means until it's right; use 1 when answering reveals the answer. */
  tries: number | null;
  mistakes: Readonly<Record<string, MistakeWords>>;
  /** The same input always gives the same problems. */
  generate(input: GenerateInput): P[];
  /** Turns untrusted JSON into a response, or null if it isn't one. */
  parseResponse(raw: unknown): R | null;
  check(problem: P, response: R): Checked;
  /**
   * A first answer in fewer seconds than this is surprisingly fast, even for someone who knows the skill well: hardly
   * time to read the problem and click. Teachers see it as a sign of rushing or outside help, so when unsure, go low.
   * A right answer may need more clicks than a wrong one, which can end at the first bad choice.
   */
  quick(problem: P, correct: boolean): number;
  /** The problem in a few plain words, for a teacher's table. */
  describe(problem: P): string;
}

/** Practice files with different problems and responses, side by side. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyPractice = PracticeModule<any, any>;

/**
 * What an activity gets when it's showing one problem of a set. Guests never have it, and without it an
 * activity must behave exactly as it always has.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface PracticeProps<P = any, R = any> {
  problem: P;
  /** Position in the set, from 0. */
  index: number;
  count: number;
  /** True once this problem is finished: right, or out of tries. */
  over: boolean;
  /**
   * Send an answer as soon as it's given, so watching the result first can't change it. With `hold`, the result
   * stays hidden until `showResult`, for activities that animate what happens.
   */
  submit(response: R, options?: { hold?: boolean }): void;
  showResult(): void;
  /** Call when the student takes a hint. */
  useHint(): void;
}

/**
 * Examples that prove a practice file right: the default export of practice.examples.ts beside it. Only tests load
 * it. src/core/practice/contract.test.ts runs them over 1,000 seeds for every activity it finds.
 */
export interface PracticeExamples<P, R> {
  /** A right answer. */
  solve(problem: P): R;
  /** Wrong answers, each with the mistake it should be recognized as (null for "just wrong"). */
  wrong(problem: P): { response: R; mistake: string | null }[];
  /** A right answer that takes the long way, or null if this problem has none. Leave out if `longWay` is never set. */
  long?(problem: P): R | null;
  /** Why the problem is wrong for its level, or null if it fits. Work it out separately from the generator. */
  misfit(problem: P, level: number): string | null;
}
