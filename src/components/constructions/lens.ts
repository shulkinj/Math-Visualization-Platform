import type { Arc, XY } from "../../core/constructions";

/** Where the board's coordinates go on the page: the pixels in one unit, and the place in the middle. */
export interface Lens {
  width: number;
  height: number;
  unit: number;
  middle: XY;
}
export const toPixels = (lens: Lens, [x, y]: XY): XY => [
  lens.width / 2 + (x - lens.middle[0]) * lens.unit,
  lens.height / 2 - (y - lens.middle[1]) * lens.unit,
];
export const toBoard = (lens: Lens, [x, y]: XY): XY => [
  lens.middle[0] + (x - lens.width / 2) / lens.unit,
  lens.middle[1] - (y - lens.height / 2) / lens.unit,
];

/** Part of a circle, in turns counterclockwise. `place` gives the pixels at a turn. */
export function arcPath([from, to]: Arc, radius: number, place: (turn: number) => XY): string {
  // In two halves, since one curve can't be told which way to go when it's nearly a whole turn.
  const curve = (turn: number) => `A${radius} ${radius} 0 0 0 ${place(turn)}`;
  return `M${place(from)} ${curve((from + to) / 2)} ${curve(to)}`;
}
