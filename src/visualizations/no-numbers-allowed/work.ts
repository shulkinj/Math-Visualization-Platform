import {
  alwaysHolds,
  crossings,
  draw,
  fits,
  gap,
  givenCount,
  repairs,
  samePlace,
  sizeOf,
  type Slip,
  type Start,
  type Step,
  type XY,
} from "../../core/constructions";
import { pick } from "../../core/math/random";
import type { SkillId } from "../../core/practice";
import { HALVES, type HalvesTask } from "./halves";
import { onBoard, turned, type LevelRules } from "./rules";
import { ROUND, type RoundTask } from "./round";
import { SAME, type SameTask } from "./same";
import { SQUARE, type SquareTask } from "./square";

/*
 * What every level shares: making starts, finding the bad step in a classmate's version, and knowing what's right.
 * Problems hold only the task's name and where the given points are, so nothing about the answer is stored.
 */

export type Task = SameTask | HalvesTask | SquareTask | RoundTask;
/** What a classmate constructs. Those with "by" are only ever a classmate's, with a segment to set the compass by. */
export type ReviewedTask =
  | "join"
  | "triangle"
  | "middle-by"
  | "fair-by"
  | "half-angle"
  | "upright-by"
  | "copy-angle"
  | "parallel-by"
  | "third"
  | "square-by";
export type BuiltTask = Exclude<Task, "middle-by" | "fair-by" | "upright-by" | "parallel-by" | "square-by">;
interface Level {
  label: string;
  skill: SkillId;
  rules: LevelRules<Task>;
}
/** Each level's rules only ever get its own tasks, which TypeScript can't see. */
const level = <T extends Task>(label: string, skill: SkillId, rules: LevelRules<T>): Level => ({
  label,
  skill,
  rules: rules as unknown as LevelRules<Task>,
});
export const LEVELS: readonly Level[] = [
  level("Same length", "construct.same-length", SAME),
  level("Cut in half", "construct.halves", HALVES),
  level("Square and parallel", "construct.square-parallel", SQUARE),
  level("Inside a circle", "construct.in-circle", ROUND),
];
const BY_TASK = new Map(LEVELS.flatMap((l) => (Object.keys(l.rules.starts) as Task[]).map((t) => [t, l] as const)));
export const isTask = (x: unknown): x is Task => BY_TASK.has(x as Task);
export const isReviewed = (task: Task): task is ReviewedTask => rulesOf(task).reviewed.includes(task);
const rulesOf = (task: Task) => BY_TASK.get(task)!.rules;
export const skillOf = (task: Task) => BY_TASK.get(task)!.skill;
export const goalOf = (task: Task) => rulesOf(task).goals[task];
export const cornersOf = (task: Task) => rulesOf(task).corners?.[task] ?? 1;
export const toolsOf = (task: Task) => rulesOf(task).tools ?? [];
export const isBuilt = (task: Task): task is BuiltTask => rulesOf(task).built.includes(task);

export function startOf(task: Task, points: readonly XY[]): Start {
  const { shapes, side } = rulesOf(task).starts[task];
  return { points, shapes, ...(side && { side }) };
}

/** The mistake of making something nearly right, if that's what this is. */
export function almostRight(task: Task, start: Start, steps: readonly Step[], answer: readonly number[]) {
  const almost = rulesOf(task).almost?.[task];
  return almost && alwaysHolds(start, steps, answer, almost.goal, 1) ? almost.mistake : null;
}

/** Far enough apart for a finger, on a phone. */
const APART = 1.2;
/** Whether a start is one its level uses: it fits, nothing is crowded, and lengths that differ plainly differ. */
export function pointsFit(task: Task, points: readonly XY[]): boolean {
  if (points.length !== rulesOf(task).starts[task].count || !points.every(onBoard)) return false;
  for (const [i, p] of points.entries()) for (const q of points.slice(i + 1)) if (gap(p, q) < APART) return false;
  return rulesOf(task).fits(task, points) && !crowded(task, points);
}

/**
 * On a phone, a tap with two things this near it has to ask which was meant. So on the usual way there, nothing that
 * gets tapped has another point or crossing this close.
 */
const CROWD = 0.5;
function crowded(task: Task, points: readonly XY[]): boolean {
  const [start, size] = [startOf(task, points), sizeOf(points)];
  return (rulesOf(task).usual[task] ?? []).some((steps) => {
    const figure = draw(start, steps);
    const tapped = figure.flatMap((t) => (t?.kind === "point" ? [t.at] : []));
    const others = figure.flatMap((a, i) => figure.slice(i + 1).flatMap((b) => crossings(a, b)));
    return tapped.some((at) => [...tapped, ...others].some((x) => x && gap(x, at) < CROWD && !samePlace(x, at, size)));
  });
}

const MOST_TRIES = 400;
export function makePoints(rand: () => number, task: Task): XY[] | null {
  for (let i = 0; i < MOST_TRIES; i++) {
    const points = turned(rand, rulesOf(task).tryPoints(rand, task));
    if (pointsFit(task, points)) return points;
  }
  return null;
}

/* ---- a classmate's construction ---- */

/** What a classmate says is right: the last point they made, or several. */
export function madeFor(task: Task, start: Start, steps: readonly Step[]): number[] {
  const first = givenCount(start);
  return (
    rulesOf(task).claims?.(task, steps, first) ?? [
      first + steps.findLastIndex((s) => s.make !== "line" && s.make !== "circle"),
    ]
  );
}

export interface Flaw {
  /** The bad step, from 0. */
  step: number;
  slip: Slip;
  /** What the step should have been. A point placed by eye needs more than one step in its place. */
  instead: Step | null;
}
/** The one step that's wrong, worked out by finding what would make it right. Null unless there's exactly one. */
export function flawOf(task: Task, points: readonly XY[], steps: readonly Step[]): Flaw | null {
  const start = startOf(task, points);
  if (!fits(start, steps)) return null;
  const answer = madeFor(task, start, steps);
  if (alwaysHolds(start, steps, answer, goalOf(task), 1)) return null;
  const plan = rulesOf(task).plan?.[task];
  const kept = (step: Step) =>
    step.make !== "circle" || !plan || plan.some((width) => width.every((id) => step.width.includes(id)));
  const found = repairs(start, steps, answer, goalOf(task), 1, kept).filter((r) =>
    steps.with(r.at, r.step).every(kept),
  );
  const eyed = steps.flatMap((s, i) => ("at" in s ? [i] : []));
  if (eyed.length > 0)
    return eyed.length === 1 && found.every((r) => r.at === eyed[0])
      ? { step: eyed[0], slip: "by-eye", instead: null }
      : null;
  const [one] = found;
  const single = found.length > 0 && found.every((r) => r.at === one.at && r.slip === one.slip);
  return single ? { step: one.at, slip: one.slip, instead: one.step } : null;
}

/** Whether a classmate's figure can be read: every point is on the board, with room around it. */
function readable(task: Task, points: readonly XY[], steps: readonly Step[]): boolean {
  const made = draw(startOf(task, points), steps);
  const places = made.flatMap((t) => (t?.kind === "point" ? [t.at] : []));
  return (
    made.every((t) => t !== null) &&
    places.every((p, i) => onBoard(p) && places.slice(i + 1).every((q) => gap(p, q) >= 0.7))
  );
}

/**
 * One classmate's version with this kind of mistake, or null if this start has none that's fair. The place of the bad
 * step is chosen before the version is, so versions that put it in the same place don't make that place likelier.
 */
export function pickVersion(rand: () => number, task: Task, points: readonly XY[], slip: Slip): Step[] | null {
  const byPlace = new Map<number, Step[][]>();
  const flaws = new Map<string, Flaw | null>();
  for (const steps of rulesOf(task).versions(task, points)) {
    // A mistake is by eye exactly when a step is, so the other versions needn't be worked out.
    if (steps.some((s) => "at" in s) !== (slip === "by-eye") || !readable(task, points, steps)) continue;
    // Drawing one last line changes nothing about what's wrong, so that's worked out once for both.
    const text = JSON.stringify(steps.at(-1)?.make === "line" ? steps.slice(0, -1) : steps);
    const known = flaws.get(text);
    const flaw = known === undefined ? flawOf(task, points, steps) : known;
    flaws.set(text, flaw);
    if (flaw?.slip === slip) byPlace.set(flaw.step, [...(byPlace.get(flaw.step) ?? []), steps]);
  }
  return byPlace.size > 0 ? pick(rand, pick(rand, [...byPlace.values()])) : null;
}
/** Whether this is one of the versions made here. */
export function isVersion(task: Task, points: readonly XY[], steps: readonly Step[]): boolean {
  const text = JSON.stringify(steps);
  return (
    rulesOf(task)
      .versions(task, points)
      .some((v) => JSON.stringify(v) === text) && readable(task, points, steps)
  );
}
