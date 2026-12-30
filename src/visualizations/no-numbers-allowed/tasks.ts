import { gap, sameLength, type Figure, type Goal, type Start, type XY } from "../../core/constructions";
import { mulberry32 } from "../../core/math";

export const placeOf = (figure: Figure, id: number): XY | null => {
  const thing = figure[id];
  return thing?.kind === "point" ? thing.at : null;
};

/** The point is as far from both ends of the segment as they are from each other. */
export const equalSides: Goal = (figure, answer, size) => {
  const [a, b, c] = [0, 1, answer[0]].map((id) => placeOf(figure, id));
  if (answer.length !== 1 || !a || !b || !c) return false;
  return sameLength(gap(a, c), gap(a, b), size) && sameLength(gap(b, c), gap(a, b), size);
};

/** How far the board shows from its middle. Both circles of any start fit inside it. */
export const REACH = 5;

/** A segment to build on, turned any way, near the middle of the board. The same number always gives the same one. */
export function segmentStart(seed: number): Start {
  const rand = mulberry32(seed);
  for (;;) {
    const spot = () => Math.round((rand() - 0.5) * 36) / 10;
    const points: XY[] = [
      [spot(), spot()],
      [spot(), spot()],
    ];
    const long = gap(points[0], points[1]);
    const fits = points.every((p) => p.every((n) => Math.abs(n) + long <= REACH - 0.05));
    if (long >= 2.9 && long <= 3.4 && fits)
      return { points, shapes: [{ make: "line", through: [0, 1], extent: "segment" }] };
  }
}
