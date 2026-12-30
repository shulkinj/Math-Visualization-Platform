import { givenCount } from "./geometry";
import type { Arc, Figure, Start, Step, XY } from "./types";

/*
 * How much of a circle has been drawn. It decides what's on the page and which crossings show, and nothing else: the
 * checker always uses whole circles. So this is the one file here that may use angles, which can round differently on
 * the server.
 */

/** This much of a turn is as good as all of it, so a hand that stops just short still closes the circle. */
const WHOLE = 0.96;
/** A crossing this near the end of an arc counts as reached. */
const NEAR = 0.008;

const wrap = (t: number) => ((t % 1) + 1) % 1;

/** The direction of a place from a center, in turns counterclockwise from the direction the width was set in. */
export function turnTo(center: XY, [a, b]: readonly [XY, XY], at: XY): number {
  const [ux, uy, vx, vy] = [b[0] - a[0], b[1] - a[1], at[0] - center[0], at[1] - center[1]];
  return wrap(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy) / (2 * Math.PI));
}
/** The place that far around. */
export function placeAt(center: XY, [a, b]: readonly [XY, XY], turn: number): XY {
  const [ux, uy] = [b[0] - a[0], b[1] - a[1]];
  const [c, s] = [Math.cos(turn * 2 * Math.PI), Math.sin(turn * 2 * Math.PI)];
  return [center[0] + c * ux - s * uy, center[1] + s * ux + c * uy];
}

export const covers = (arcs: readonly Arc[] | undefined, turn: number) =>
  !arcs || arcs.some(([from, to]) => wrap(turn - from + NEAR) <= to - from + 2 * NEAR);

/** One more arc, joined to any it touches. Undefined is the whole circle. */
export function withArc(arcs: readonly Arc[] | undefined, [low, high]: Arc): readonly Arc[] | undefined {
  if (!arcs) return undefined;
  let [from, to] = [low, high];
  let apart = [...arcs];
  for (let i = 0; i < apart.length; i++) {
    const shift = [-2, -1, 0, 1, 2].find((n) => apart[i][0] + n <= to && apart[i][1] + n >= from);
    if (shift === undefined) continue;
    [from, to] = [Math.min(from, apart[i][0] + shift), Math.max(to, apart[i][1] + shift)];
    apart = apart.toSpliced(i, 1);
    i = -1;
  }
  if (to - from >= WHOLE) return undefined;
  const begin = wrap(from);
  return [...apart, [begin, begin + to - from]];
}

/**
 * The drawn parts of a circle, or undefined for all of it. An arc stretches to keep the points made on it, since they
 * can slide past its end as the figure moves.
 */
export function inkOf(start: Start, steps: readonly Step[], figure: Figure, id: number): readonly Arc[] | undefined {
  const first = givenCount(start);
  const step = steps[id - first] as Step | undefined;
  if (step?.make !== "circle" || !step.arcs) return undefined;
  const [center, a, b] = [step.center, ...step.width].map((n) => figure[n]);
  if (center?.kind !== "point" || a?.kind !== "point" || b?.kind !== "point") return step.arcs;
  let arcs: readonly Arc[] | undefined = step.arcs;
  steps.forEach((s, i) => {
    const thing = figure[first + i];
    if (!arcs || s.make !== "cross" || !s.of.includes(id) || thing?.kind !== "point") return;
    const turn = turnTo(center.at, [a.at, b.at], thing.at);
    if (covers(arcs, turn)) return;
    // From the nearest end of any arc.
    const ends = arcs.flatMap(([from, to]): Arc[] => [
      [from - wrap(from - turn), from],
      [to, to + wrap(turn - to)],
    ]);
    arcs = withArc(
      arcs,
      ends.reduce((best, end) => (end[1] - end[0] < best[1] - best[0] ? end : best)),
    );
  });
  return arcs;
}
