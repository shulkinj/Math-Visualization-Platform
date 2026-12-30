import { covers, inkOf, turnTo } from "./arcs";
import { crossings, draw, givenCount, samePlace, sizeOf } from "./geometry";
import { alwaysSame, isPoint } from "./replay";
import type { Start, Step, Which, XY } from "./types";

/** Somewhere exact to click: a point that's there, or a crossing that could become one. */
export type Spot =
  { kind: "point"; id: number; at: XY } | { kind: "crossing"; of: readonly [number, number]; which: Which; at: XY };

/**
 * Every point, and every crossing that isn't one yet. When one of two crossings is a point already, the other is kept
 * as "not that point": numbered crossings can trade places as the figure moves, and that can't. Where only part of a
 * circle is drawn, only the crossings on that part are there.
 */
export function spotsOn(start: Start, steps: readonly Step[]): Spot[] {
  const figure = draw(start, steps);
  const size = sizeOf(start.points);
  const next = givenCount(start) + steps.length;
  const points: Extract<Spot, { kind: "point" }>[] = [];
  const shapes: number[] = [];
  figure.forEach((thing, id) => {
    if (thing?.kind === "point") points.push({ kind: "point", id, at: thing.at });
    else if (thing) shapes.push(id);
  });
  /** The point that's always at this crossing, if there is one. */
  const already = (cross: Step, at: XY) =>
    points.find((p) => samePlace(p.at, at, size) && alwaysSame(start, [...steps, cross], p.id, next));

  const drawn = new Map(shapes.map((id) => [id, inkOf(start, steps, figure, id)]));
  const reached = (id: number, at: XY) => {
    const step = steps[id - givenCount(start)] as Step | undefined;
    if (step?.make !== "circle" || !drawn.get(id)) return true;
    const [center, a, b] = [step.center, ...step.width].map((n) => points.find((p) => p.id === n)!.at);
    return covers(drawn.get(id), turnTo(center, [a, b], at));
  };

  const found: Extract<Spot, { kind: "crossing" }>[] = [];
  for (const [n, i] of shapes.entries())
    for (const j of shapes.slice(n + 1)) {
      const of = [i, j] as const;
      const both = crossings(figure[i], figure[j]);
      const known = both.map((at, k) => at && already({ make: "cross", of, which: k as 0 | 1 }, at));
      both.forEach((at, k) => {
        if (!at || known[k] || !reached(i, at) || !reached(j, at)) return;
        const other = known[1 - k];
        const which: Which = other ? { not: other.id } : (k as 0 | 1);
        const cross: Step = { make: "cross", of, which };
        // Three things through one place make one crossing, not three.
        const twin = found.some(
          (f) =>
            samePlace(f.at, at, size) &&
            alwaysSame(start, [...steps, { make: "cross", of: f.of, which: f.which }, cross], next, next + 1),
        );
        if (!twin) found.push({ kind: "crossing", of, which, at });
      });
    }
  return [...points, ...found];
}

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
/** A point's letter: given ones first, then in the order they're made. */
export function letterOf(start: Start, steps: readonly Step[], id: number): string {
  let n = 0;
  for (let i = 0; i < id; i++) if (isPoint(start, steps, i)) n++;
  return LETTERS[n % 26] + (n < 26 ? "" : String(Math.floor(n / 26)));
}
