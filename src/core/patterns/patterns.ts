/** The built-in growing patterns, and a few ways someone might see each one. */
import { dot, line, type Dot, type Figure } from "./dots";
import type { Bubble } from "./grouping";
import { poly, type Poly } from "./poly";

export interface ExampleView {
  /** For authors and tests. It gives the rule away, so don't show it to students. */
  name: string;
  /** Kinds, in the order they should be written. */
  kinds: readonly string[];
  build: (n: number) => Bubble[];
}

export interface Pattern {
  id: string;
  title: string;
  figure: (n: number) => Figure;
  truth: Poly;
  exampleViews: readonly ExampleView[];
}

/** Kind ids. The UI gives each one a color. */
export const KIND_IDS = ["k1", "k2", "k3", "k4", "k5"] as const;

export const FIGURE_NUMBERS = [1, 2, 3, 4] as const;

/** Builds a view from lists of dots per kind. Empty groups are left out. */
function view(name: string, groupsOf: (n: number) => Dot[][][]): ExampleView {
  return {
    name,
    kinds: KIND_IDS.slice(0, groupsOf(1).length),
    build: (n) =>
      groupsOf(n).flatMap((groups, k) =>
        groups
          .filter((dots) => dots.length > 0)
          .map((dots, i) => ({ id: `${KIND_IDS[k]}-${n}-${i}`, kind: KIND_IDS[k], dots })),
      ),
  };
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** Three arms of dots `from` to n, going up, left and right from the center. */
const arms = (n: number, from: number) => [
  line(0, -from, 0, -1, n - from + 1),
  line(-from, 0, -1, 0, n - from + 1),
  line(from, 0, 1, 0, n - from + 1),
];

const ARMS: Pattern = {
  id: "arms",
  title: "Three arms",
  figure: (n) => [dot(0, 0), ...arms(n, 1).flat()],
  truth: poly(1, 3),
  exampleViews: [
    view("1 + 3n", (n) => [[[dot(0, 0)]], arms(n, 1)]),
    view("4 + 3(n-1)", (n) => [[[dot(0, 0), ...arms(1, 1).flat()]], arms(n, 2)]),
    view("(2n+1) + n", (n) => [[line(-n, 0, 1, 0, 2 * n + 1)], [line(0, -1, 0, -1, n)]]),
  ],
};

const RING: Pattern = {
  id: "ring",
  title: "Square ring",
  figure: (n) => [
    ...line(0, 0, 1, 0, n + 1),
    ...line(n + 1, 0, 0, 1, n + 1),
    ...line(n + 1, n + 1, -1, 0, n + 1),
    ...line(0, n + 1, 0, -1, n + 1),
  ],
  truth: poly(4, 4),
  exampleViews: [
    view("4 + 4n", (n) => [
      [[dot(0, 0)], [dot(n + 1, 0)], [dot(n + 1, n + 1)], [dot(0, n + 1)]],
      [line(1, 0, 1, 0, n), line(n + 1, 1, 0, 1, n), line(1, n + 1, 1, 0, n), line(0, 1, 0, 1, n)],
    ]),
    // Each side takes the corner that comes after it, going clockwise.
    view("4(n+1)", (n) => [
      [line(1, 0, 1, 0, n + 1), line(n + 1, 1, 0, 1, n + 1), line(n, n + 1, -1, 0, n + 1), line(0, n, 0, -1, n + 1)],
    ]),
    view("2(n+2) + 2n", (n) => [
      [line(0, 0, 1, 0, n + 2), line(0, n + 1, 1, 0, n + 2)],
      [line(0, 1, 0, 1, n), line(n + 1, 1, 0, 1, n)],
    ]),
  ],
};

const RECTANGLE: Pattern = {
  id: "rectangle",
  title: "Growing rectangle",
  figure: (n) => range(n + 1).flatMap((row) => line(0, row, 1, 0, n)),
  truth: poly(0, 1, 1),
  exampleViews: [
    view("n(n+1)", (n) => [range(n).map((col) => line(col, 0, 0, 1, n + 1))]),
    view("n^2 + n", (n) => [[range(n).flatMap((row) => line(0, row, 1, 0, n))], [line(0, n, 1, 0, n)]]),
    view("(n+1)n", (n) => [range(n + 1).map((row) => line(0, row, 1, 0, n))]),
  ],
};

export const PATTERNS = { arms: ARMS, ring: RING, rectangle: RECTANGLE } as const;
export type PatternId = keyof typeof PATTERNS;
