import { applyOp, contains, type Ray } from "./ray";
import { EPS, fmt, transform, type Op } from "./transform";

/** m·x + c, the expression on the left of an inequality. */
export interface Linear {
  m: number;
  c: number;
}
export interface Move {
  op: Op;
  k: number;
}
export interface RayProblem {
  id: string;
  /** The left side exactly as first written, e.g. "4 - x". */
  label: string;
  expr: Linear;
  /** Which values of the left side satisfy the inequality. */
  ray: Ray;
  /** One way to solve it. */
  steps: Move[];
  answer: Ray;
}

const ray = (dir: Ray["dir"], end: number, closed = false): Ray => ({ dir, end, closed });

export const RAY_PROBLEMS: readonly RayProblem[] = [
  {
    id: "positive",
    label: "2x + 1",
    expr: { m: 2, c: 1 },
    ray: ray("lt", 9),
    steps: [
      { op: "add", k: -1 },
      { op: "divide", k: 2 },
    ],
    answer: ray("lt", 4),
  },
  {
    id: "boss",
    label: "-2x + 1",
    expr: { m: -2, c: 1 },
    ray: ray("lt", 9),
    steps: [
      { op: "add", k: -1 },
      { op: "divide", k: -2 },
    ],
    answer: ray("gt", -4),
  },
  {
    id: "negative-three",
    label: "-3x + 4",
    expr: { m: -3, c: 4 },
    ray: ray("gt", 16),
    steps: [
      { op: "add", k: -4 },
      { op: "divide", k: -3 },
    ],
    answer: ray("lt", -4),
  },
  {
    id: "minus-x",
    label: "4 - x",
    expr: { m: -1, c: 4 },
    ray: ray("gt", 1, true),
    steps: [
      { op: "add", k: -4 },
      { op: "multiply", k: -1 },
    ],
    answer: ray("lt", 3, true),
  },
  {
    id: "over-negative",
    label: "\\frac{x}{-2}",
    expr: { m: -0.5, c: 0 },
    ray: ray("lt", 3),
    steps: [{ op: "multiply", k: -2 }],
    answer: ray("gt", -6),
  },
];

/** Do the same thing to the whole left side. Undefined when it can't be done (dividing by 0). */
export function applyToLinear({ m, c }: Linear, { op, k }: Move): Linear | undefined {
  if (op === "add") return { m, c: transform("add", k, c)! };
  const m2 = transform(op, k, m);
  const c2 = transform(op, k, c);
  return m2 === undefined || c2 === undefined ? undefined : { m: m2, c: c2 };
}

export const isIsolated = ({ m, c }: Linear) => Math.abs(m - 1) < EPS && Math.abs(c) < EPS;

/** Writes a number as a whole number or a fraction when it is one with a small bottom. */
function ratio(v: number): { n: number; d: number } | null {
  for (let d = 1; d <= 60; d++) if (Math.abs(v * d - Math.round(v * d)) < 1e-7) return { n: Math.round(v * d), d };
  return null;
}
const numTex = (v: number) => {
  const r = ratio(v);
  if (!r) return fmt(v);
  return r.d === 1 ? `${r.n}` : `${r.n < 0 ? "-" : ""}\\frac{${Math.abs(r.n)}}{${r.d}}`;
};

/** "x", "-2x + 1", "-\frac{x}{2}" */
export function linearTex({ m, c }: Linear): string {
  const r = ratio(m);
  let x: string;
  if (Math.abs(m) < EPS) return numTex(c);
  if (r) {
    const top = Math.abs(r.n) === 1 ? "x" : `${Math.abs(r.n)}x`;
    x = `${r.n < 0 ? "-" : ""}${r.d === 1 ? top : `\\frac{${top}}{${r.d}}`}`;
  } else x = `${fmt(m)}x`;
  if (Math.abs(c) < EPS) return x;
  return `${x} ${c < 0 ? "-" : "+"} ${numTex(Math.abs(c))}`;
}

/** A sensible next move towards x on its own: undo what's added, then undo what multiplies. Null when done. */
export function nextMove(e: Linear): Move | null {
  if (Math.abs(e.c) > EPS) return { op: "add", k: -e.c };
  if (Math.abs(e.m - 1) < EPS) return null;
  const r = ratio(e.m);
  // x/3 and -x/2 undo by multiplying; whole multiples by dividing.
  if (r && r.d > 1) return { op: "multiply", k: r.d * Math.sign(e.m) };
  return { op: "divide", k: e.m };
}

export const solveWith = (p: RayProblem) =>
  p.steps.reduce<Ray | null>((r, s) => (r ? applyOp(r, s.op, s.k) : null), p.ray);

/* ---------------------------------------------------------------- the boss level */

/** -2x + 1 < 9, and the answer a student wrote after forgetting to reverse the symbol. */
export const BOSS = {
  problem: RAY_PROBLEMS.find((p) => p.id === "boss")!,
  wrong: ray("lt", -4),
} as const;

export const leftSideAt = (p: RayProblem, x: number) => p.expr.m * x + p.expr.c + 0;
/** Does x satisfy the inequality as first written? */
export const holdsAt = (p: RayProblem, x: number) => contains(p.ray, leftSideAt(p, x));
/** Does the wrong answer disagree with the original at x? */
export const isBossMismatch = (x: number) => contains(BOSS.wrong, x) !== holdsAt(BOSS.problem, x);
