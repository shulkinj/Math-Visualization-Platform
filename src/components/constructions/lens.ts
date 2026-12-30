import type { XY } from "../../core/constructions";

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
