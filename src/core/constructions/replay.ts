import { streamFor } from "../math/random";
import { behind, draw, gap2, givenCount, samePlace, sizeOf } from "./geometry";
import type { Figure, Start, Step, XY } from "./types";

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

export type Slip = "by-eye" | "changed-width" | "wrong-center" | "wrong-crossing";

/**
 * What went wrong in a construction that isn't right, if it can be told. It changes one thing at a time and sees
 * whether that would have made it right.
 */
export function slipIn(
  start: Start,
  steps: readonly Step[],
  answer: readonly number[],
  goal: Goal,
  seed: number,
): Slip | null {
  const first = givenCount(start);
  const used = [...behind(start, steps, answer)].filter((id) => id >= first).sort((a, b) => a - b);
  const stepOf = (id: number) => steps[id - first];
  const works = (id: number, step: Step) => alwaysHolds(start, steps.with(id - first, step), answer, goal, seed);
  // The thing pointed to was itself put there by eye.
  if (answer.some((id) => id >= first && ["free", "on"].includes(stepOf(id).make))) return "by-eye";

  const circles = used.flatMap((id) => {
    const step = stepOf(id);
    return step.make === "circle" ? [{ id, step }] : [];
  });
  const widths = circles.map(({ step }) => step.width);
  for (const { id, step } of circles)
    for (const width of widths)
      if (width !== step.width && Math.max(...width) < id && works(id, { ...step, width })) return "changed-width";
  for (const { id, step } of circles)
    for (let center = 0; center < id; center++)
      if (center !== step.center && isPoint(start, steps, center) && works(id, { ...step, center }))
        return "wrong-center";
  for (const id of used) {
    const step = stepOf(id);
    if (step.make !== "cross") continue;
    const { which } = step;
    const others = typeof which === "number" ? ([which ? 0 : 1] as const) : ([0, 1] as const);
    if (others.some((other) => works(id, { ...step, which: other }))) return "wrong-crossing";
  }
  return used.some((id) => ["free", "on"].includes(stepOf(id).make)) ? "by-eye" : null;
}

/** Whether a number names a point, going by how it was made. */
export function isPoint(start: Start, steps: readonly Step[], id: number): boolean {
  if (id < start.points.length) return true;
  const step = steps[id - givenCount(start)] as Step | undefined;
  return step !== undefined && step.make !== "line" && step.make !== "circle";
}
