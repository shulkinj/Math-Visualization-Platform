import { streamFor } from "../math/random";
import { behind, crossings, draw, gap2, givenCount, keepsSide, onto, redraw, samePlace, sizeOf } from "./geometry";
import type { Figure, Start, Step, Which, XY } from "./types";

/** Whether the things pointed to are what was asked for, on one figure. */
export type Goal = (figure: Figure, answer: readonly number[], size: number) => boolean;

/** Working starts wanted, the fewest that will do, and how many to try. */
const WANTED = 8;
const FEWEST = 5;
const TRIES = 80;
/** How far given points move and free ones are nudged, as shares of the figure's size. */
const MOVE = 0.22;
const NUDGE = 0.03;
/** Each try stays a little closer to the student's own figure, where the steps are known to work. */
const CALMER = 0.94;

export interface Replay {
  figure: Figure;
  size: number;
}

/**
 * The same steps on other starts. Points put by eye ride along with the first two given points, and are nudged, so a
 * free choice still works and a lucky guess doesn't. A start where `ids` can't all be made is skipped.
 */
export function replays(
  start: Start,
  steps: readonly Step[],
  ids: readonly number[],
  seed: number,
  wanted = WANTED,
): Replay[] {
  const rand = streamFor("construction", seed);
  const size = sizeOf(start.points);
  const needed = [...behind(start, steps, ids)];
  const found: Replay[] = [];
  const [a, b] = start.points;
  for (let i = 0, calm = 1; i < TRIES && found.length < wanted; i++, calm *= CALMER) {
    const shift = (at: XY, by: number): XY => [
      at[0] + (rand() - 0.5) * 2 * by * size * calm,
      at[1] + (rand() - 0.5) * 2 * by * size * calm,
    ];
    const points = start.points.map((p) => shift(p, MOVE));
    if (!keepsSide(start, points)) continue;
    // The turn and stretch that take the first two given points to where they went.
    const [u, v] = [
      [b[0] - a[0], b[1] - a[1]],
      [points[1][0] - points[0][0], points[1][1] - points[0][1]],
    ];
    const long = gap2(a, b);
    const [c, s] = [(u[0] * v[0] + u[1] * v[1]) / long, (u[0] * v[1] - u[1] * v[0]) / long];
    const ride = (at: XY): XY => {
      const [x, y] = [at[0] - a[0], at[1] - a[1]];
      return shift([points[0][0] + c * x - s * y, points[0][1] + s * x + c * y], NUDGE);
    };
    const figure = draw(
      { ...start, points },
      steps.map((step) => ("at" in step ? { ...step, at: ride(step.at) } : step)),
    );
    if (needed.every((id) => figure[id])) found.push({ figure, size: sizeOf(points) });
  }
  return found;
}

/** Whether a construction is right: it does what was asked on every start, not just on the one drawn. */
export function alwaysHolds(
  start: Start,
  steps: readonly Step[],
  answer: readonly number[],
  goal: Goal,
  seed: number,
): boolean {
  // It has to be right as drawn, which is much quicker to check.
  if (!goal(draw(start, steps), answer, sizeOf(start.points))) return false;
  const found = replays(start, steps, answer, seed);
  return found.length >= FEWEST && found.every(({ figure, size }) => goal(figure, answer, size));
}

/** Whether two points are the same one however the figure moves, rather than close by luck. */
export function alwaysSame(start: Start, steps: readonly Step[], a: number, b: number): boolean {
  return replays(start, steps, [a, b], 1, 4).every(({ figure, size }) => {
    const [p, q] = [figure[a], figure[b]];
    return p?.kind === "point" && q?.kind === "point" && samePlace(p.at, q.at, size);
  });
}

/**
 * Whether a point is always on both of two things, so it's always one of the places where they cross. It may not
 * always be the same numbered one: where a circle through an angle's corner crosses a side, the corner comes first or
 * second as the angle opens. Things that only touch can seem to miss, after rounding, so this doesn't cross them.
 */
export function alwaysOnBoth(start: Start, steps: readonly Step[], id: number, of: readonly [number, number]): boolean {
  return replays(start, steps, [id, ...of], 1, 4).every(({ figure, size }) => {
    const p = figure[id];
    if (p?.kind !== "point") return false;
    return of.every((n) => {
      const shape = figure[n];
      const nearest = shape && onto(shape, p.at);
      return !!nearest && samePlace(nearest, p.at, size);
    });
  });
}

export type Slip = "by-eye" | "changed-width" | "wrong-center" | "wrong-crossing";

/** One step that could be done differently, to make a wrong construction right. */
export interface Repair {
  /** Which step, from 0. */
  at: number;
  slip: Slip;
  step: Step;
}

const MOST_PLACES = 12;
/**
 * Every single change that would make a construction right. It tries, for each step the answer depends on: a crossing
 * in place of a point put by eye, another width or center for a circle, and another crossing.
 */
export function repairs(
  start: Start,
  steps: readonly Step[],
  answer: readonly number[],
  goal: Goal,
  seed: number,
  /** Changes not worth trying, such as a compass width that isn't in the plan. */
  allowed: (step: Step) => boolean = () => true,
): Repair[] {
  const first = givenCount(start);
  const used = [...behind(start, steps, answer)].filter((id) => id >= first).sort((a, b) => a - b);
  const segments = start.shapes.flatMap((s) => (s.make === "line" && s.extent === "segment" ? [s.through] : []));
  const places = Array.from({ length: first + steps.length }, (_, id) => id).filter((id) => isPoint(start, steps, id));
  // Any two points could set the width, but in a long construction that's too many to try.
  const widths =
    places.length <= MOST_PLACES
      ? places.flatMap((a, i) => places.slice(i + 1).map((b) => [a, b] as const))
      : [...segments, ...used.flatMap((id) => widthOf(steps[id - first]))];
  const figure = draw(start, steps);
  const size = sizeOf(start.points);
  /** Both crossings by side, and "not this point" for each point that's at one of them. */
  const whichOnes = (i: number, j: number, before: number): Which[] => {
    const at = crossings(figure[i], figure[j]);
    const known = figure.slice(0, before).flatMap((thing, id) => {
      const there = thing?.kind === "point" && at.some((x) => x && samePlace(x, thing.at, size));
      return there ? [{ not: id }] : [];
    });
    return [0, 1, ...known];
  };
  const found: Repair[] = [];
  for (const id of used) {
    const old = steps[id - first];
    const tried = new Set([JSON.stringify(old)]);
    const before = figure.slice(0, id);
    const attempt = (slip: Slip, step: Step) => {
      if (!allowed(step)) return;
      const text = JSON.stringify(step);
      if (tried.has(text)) return;
      tried.add(text);
      // Most changes don't even work as drawn, and only what comes after the change has to be drawn again.
      if (!goal(redraw(before, [step, ...steps.slice(id - first + 1)]), answer, size)) return;
      if (alwaysHolds(start, steps.with(id - first, step), answer, goal, seed))
        found.push({ at: id - first, slip, step });
    };
    if (old.make === "circle") {
      const same = ([a, b]: readonly [number, number]) => old.width.includes(a) && old.width.includes(b);
      for (const width of widths)
        if (!same(width) && Math.max(...width) < id) attempt("changed-width", { ...old, width });
      for (let center = 0; center < id; center++)
        if (isPoint(start, steps, center)) attempt("wrong-center", { ...old, center });
    } else if (makesPoint(old)) {
      const shapes = Array.from({ length: id }, (_, i) => i).filter((i) => !isPoint(start, steps, i));
      for (const i of shapes)
        for (const j of shapes)
          if (i < j)
            for (const which of whichOnes(i, j, id))
              attempt(old.make === "cross" ? "wrong-crossing" : "by-eye", { make: "cross", of: [i, j], which });
    }
  }
  return found;
}
const widthOf = (step: Step) => (step.make === "circle" ? [step.width] : []);

/** What went wrong in a construction that isn't right, if it can be told: what one change would have made it right. */
export function slipIn(
  start: Start,
  steps: readonly Step[],
  answer: readonly number[],
  goal: Goal,
  seed: number,
): Slip | null {
  const first = givenCount(start);
  const byEye = (id: number) => id >= first && "at" in steps[id - first];
  // The thing pointed to was itself put there by eye.
  if (answer.some(byEye)) return "by-eye";
  const found = repairs(start, steps, answer, goal, seed);
  for (const slip of ["changed-width", "wrong-center", "wrong-crossing"] as const)
    if (found.some((r) => r.slip === slip)) return slip;
  return [...behind(start, steps, answer)].some(byEye) ? "by-eye" : null;
}

const makesPoint = (step: Step): step is Extract<Step, { make: "free" | "on" | "cross" }> =>
  step.make === "free" || step.make === "on" || step.make === "cross";
/** Whether a number names a point, going by how it was made. */
export function isPoint(start: Start, steps: readonly Step[], id: number): boolean {
  if (id < start.points.length) return true;
  const step = steps[id - givenCount(start)] as Step | undefined;
  return step !== undefined && makesPoint(step);
}
