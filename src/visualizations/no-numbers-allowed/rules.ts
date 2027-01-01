import { gap, type Goal, type Start, type Step, type XY } from "../../core/constructions";

export type Pair = readonly [number, number];

/** What one level asks for. Levels are built from this, and work.ts does the rest. */
export interface LevelRules<T extends string> {
  /** What students construct. */
  built: readonly T[];
  /** What a classmate constructs, with one bad step. Each can go wrong in all four ways, so it never hints at which. */
  reviewed: readonly T[];
  /** How many points a student has to point to, when it's more than one. */
  corners?: Partial<Record<T, number>>;
  /** Tools that do several steps at once, for students who've already done those steps themselves. */
  tools?: readonly ("halve" | "split")[];
  /** The points a classmate says are right, when it's more than the last one they made. `first` is the first number. */
  claims?: (task: T, steps: readonly Step[], first: number) => number[];
  /** What's on the board besides points, and how many points there are. */
  starts: Readonly<Record<T, { count: number; shapes: Start["shapes"]; side?: Start["side"] }>>;
  goals: Readonly<Record<T, Goal>>;
  /** Things that are nearly what was asked, each with the mistake it shows. */
  almost?: Partial<Record<T, { goal: Goal; mistake: string }>>;
  /**
   * The only compass widths in a classmate's plan. Without one, two circles that don't match could be put right by
   * changing either one, and there'd be no single bad step.
   */
  plan?: Partial<Record<T, readonly Pair[]>>;
  /** Points that might do. */
  tryPoints: (rand: () => number, task: T) => XY[];
  /** The usual ways to construct each one, to be sure nothing a student has to tap is crowded. */
  usual: Partial<Record<T, readonly (readonly Step[])[]>>;
  /** Whether they do, once they're known to be on the board and well apart. */
  fits: (task: T, points: readonly XY[]) => boolean;
  /** Every classmate's version that goes wrong in one step. The last point made is what they were after. */
  versions: (task: T, points: readonly XY[]) => Step[][];
}

export const segment = (a: number, b: number) => ({ make: "line", through: [a, b], extent: "segment" }) as const;
export const ray = (a: number, b: number) => ({ make: "line", through: [a, b], extent: "ray" }) as const;
export const wholeLine = (a: number, b: number) => ({ make: "line", through: [a, b], extent: "line" }) as const;

/** Everything a student must reach is this near the middle, on a board that shows 5 each way. */
const EDGE = 4.6;
export const onBoard = (at: XY) => at.every((n) => Math.abs(n) <= EDGE);
export const between = (n: number, low: number, high: number) => n >= low && n <= high;
export const clearOf = (points: readonly XY[], at: XY, room = 0.8) => points.every((p) => gap(p, at) >= room);

const near = (rand: () => number, low: number, high: number) => Math.round((low + rand() * (high - low)) * 10) / 10;
/** Somewhere in a box, to the nearest tenth. */
export const inBox =
  (rand: () => number) =>
  (x: Pair, y: Pair): XY => [near(rand, ...x), near(rand, ...y)];
/** One of the eight ways to turn or flip the board. Adding 0 keeps −0 out, which a link would lose. */
export function turned(rand: () => number, points: readonly XY[]): XY[] {
  const [swap, x, y] = [rand() < 0.5, rand() < 0.5 ? 1 : -1, rand() < 0.5 ? 1 : -1];
  return points.map(([p, q]) => (swap ? [x * q + 0, y * p + 0] : [x * p + 0, y * q + 0]));
}

/** So far from one point, going towards another. */
export const towards = (from: XY, to: XY, far: number): XY => {
  const share = far / gap(from, to);
  return [from[0] + share * (to[0] - from[0]), from[1] + share * (to[1] - from[1])];
};

/** Two circles through each other's centers, both places they cross, and the line through those. */
export const halve = (a: number, b: number, first: number): Step[] => [
  circle(a, [a, b]),
  circle(b, [a, b]),
  crossing(first, first + 1, 0),
  crossing(first, first + 1, 1),
  lineOn(first + 2, first + 3),
];

export const circle = (center: number, [a, b]: Pair): Step => ({ make: "circle", center, width: [a, b] });
export const crossing = (a: number, b: number, which: 0 | 1 | { not: number }): Step => ({
  make: "cross",
  of: [a, b],
  which,
});
export const lineOn = (a: number, b: number): Step => ({ make: "line", through: [a, b] });
/** Put by eye where it looks right: as near as a careful student could. */
export const byEye = (of: number, [x, y]: XY): Step => ({
  make: "on",
  of,
  at: [Math.round(x * 100) / 100 + 0, Math.round(y * 100) / 100 + 0],
});

/**
 * Steps written with names in place of numbers, so they can be put in another order. Each is given the numbers of the
 * ones before it.
 */
export type Named = readonly [name: string, step: (id: Readonly<Record<string, number>>) => Step];
export function numbered(first: number, steps: readonly Named[]): Step[] {
  const id: Record<string, number> = {};
  return steps.map(([name, step], i) => {
    const made = step(id);
    id[name] = first + i;
    return made;
  });
}
