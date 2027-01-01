export type XY = readonly [number, number];

/** Which of two crossings: one side of the pair, or "the one that isn't this point", when one of them is a point already. */
export type Which = 0 | 1 | { not: number };

/**
 * A drawn part of a circle, from one direction counterclockwise to another. Directions are in turns, from 0 to 1,
 * measured from the direction the width was set in, so an arc turns with the figure.
 */
export type Arc = readonly [from: number, to: number];

/**
 * One thing made on the board. Things are numbered from 0: the points given, then the shapes given, then each step.
 * A step names what it uses by number, so the same steps can be done again on another start.
 */
export type Step =
  /** A point put somewhere by eye. */
  | { make: "free"; at: XY }
  /** A point put by eye on a line or circle. */
  | { make: "on"; of: number; at: XY }
  /** Where two things cross. */
  | { make: "cross"; of: readonly [number, number]; which: Which }
  | { make: "line"; through: readonly [number, number] }
  /** The line that cuts between two points in half, at a right angle. One step, for students who've built it. */
  | { make: "halve"; between: readonly [number, number] }
  /** The line that cuts an angle in half, from its corner and a point on each side. */
  | { make: "split"; corner: number; sides: readonly [number, number] }
  /**
   * The compass, opened from one point to another, with its needle at a center. `arcs` are the parts drawn, when it
   * isn't the whole circle. They're only for the page: the checker uses the whole circle.
   */
  | { make: "circle"; center: number; width: readonly [number, number]; arcs?: readonly Arc[] };

/** How much of a line there is: all of it, from its first point on, or only between its two points. */
export type Extent = "line" | "ray" | "segment";

/** What's on the board to begin with. */
export interface Start {
  points: readonly XY[];
  shapes: readonly (
    | { make: "line"; through: readonly [number, number]; extent: Extent }
    | { make: "circle"; center: number; width: readonly [number, number] }
  )[];
  /**
   * Three given points where the third has to stay on its side of the line through the others. Which of two crossings
   * is right can depend on the side, as when a parallel line is made, and then the figure can't be turned inside out.
   */
  side?: readonly [number, number, number];
}

export type Thing =
  | { kind: "point"; at: XY }
  | { kind: "line"; a: XY; b: XY; extent: Extent }
  /** `r2` is the width squared, so no root is taken that isn't needed. */
  | { kind: "circle"; center: XY; r2: number };

/** Everything on the board, by number. Null when it can't be made, such as a crossing of two circles that miss. */
export type Figure = readonly (Thing | null)[];
