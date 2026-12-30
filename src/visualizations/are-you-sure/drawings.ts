/*
 * The figures for the geometry proofs, as points with y going up. Points with a capital letter are named on the page.
 * Numbered points only mark where a line ends.
 */

export type XY = readonly [number, number];
/** An angle: a point on one side, its corner, and a point on the other. */
export type AngleOf = readonly [string, string, string];

export interface Drawing {
  points: Record<string, XY>;
  /** Lines from point to point. */
  lines: readonly LineOf[];
  /** Angles by their letter. */
  angles: Record<string, AngleOf>;
  /** Angles we're told are 90°. */
  square?: readonly string[];
}
export interface LineOf {
  ends: readonly [string, string];
  /** Lines we're told are parallel have the same number of arrows. */
  arrows?: number;
  /** Sides we're told are equal have the same number of ticks. */
  ticks?: number;
  /** A step of the proof draws it. */
  added?: boolean;
}

const line = (ends: string, more: Omit<LineOf, "ends"> = {}): LineOf => ({
  ends: ends.split("-") as [string, string],
  ...more,
});
const rad = (deg: number) => (deg * Math.PI) / 180;
const at = (deg: number, far: number, [x, y]: XY = [0, 0]): XY => [
  x + far * Math.cos(rad(deg)),
  y + far * Math.sin(rad(deg)),
];

/** Two level lines and one that crosses them, at the corners 5 and 6. */
const crossed = (lean: number, arrows: number) => {
  const x = 2 / Math.tan(rad(lean));
  return {
    points: {
      "1": [-5, 2],
      "2": [5, 2],
      "3": [-5, -2],
      "4": [5, -2],
      "5": [x, 2],
      "6": [-x, -2],
      "7": at(lean, 4.6),
      "8": at(lean + 180, 4.6),
    } as Record<string, XY>,
    lines: [line("1-2", { arrows }), line("3-4", { arrows }), line("7-8")],
  };
};

/** A parallelogram, or something that turns out to be one, with corners in order around it. */
const slanted = (k: number): Record<string, XY> =>
  k === 0
    ? { A: [-5, -2.2], B: [2.8, -2.2], C: [5, 2.2], D: [-2.8, 2.2] }
    : { A: [-4.2, -2.6], B: [2.8, -2.6], C: [4.2, 2.6], D: [-2.8, 2.6] };
const FOUR = { a: ["B", "A", "C"], b: ["B", "C", "A"], c: ["D", "C", "A"], d: ["D", "A", "C"] } as const;

/** A triangle with two equal sides, and a line down the middle. */
const middle = (k: number): Record<string, XY> => {
  const [w, h] = k === 0 ? [3.4, 3.2] : [2.7, 3.4];
  return { A: [0, h], B: [-w, -h], C: [w, -h], D: [0, -h] };
};

/** Each proof's figure, in two shapes. */
export const DRAWINGS = {
  opposite: (k) => ({
    points: { "1": [-5, 0], "2": [5, 0], "3": at(k ? 68 : 48, 4), "4": at((k ? 68 : 48) + 180, 4), "5": [0, 0] },
    lines: [line("1-2"), line("3-4")],
    angles: { a: ["2", "5", "3"], b: ["3", "5", "1"], c: ["1", "5", "4"] },
  }),
  alternate: (k) => ({
    ...crossed(k ? 70 : 52, 1),
    angles: { a: ["2", "5", "7"], b: ["1", "5", "8"], c: ["4", "6", "7"] },
  }),
  "alternate-back": (k) => ({
    ...crossed(k ? 70 : 52, 0),
    angles: { a: ["2", "5", "7"], b: ["1", "5", "8"], c: ["4", "6", "7"] },
  }),
  "same-side": (k) => ({
    ...crossed(k ? 70 : 52, 1),
    angles: { a: ["1", "5", "8"], b: ["2", "5", "8"], c: ["4", "6", "7"] },
  }),
  halves: (k) => {
    const wide = k ? 104 : 72;
    return {
      points: {
        "1": [-5, 0],
        "2": [5, 0],
        "3": [0, 0],
        "4": at(wide / 2, 5),
        "5": at(wide, 5),
        "6": at(90 + wide / 2, 5),
      },
      lines: [line("1-2"), line("3-4"), line("3-5"), line("3-6")],
      angles: { a: ["2", "3", "4"], b: ["4", "3", "5"], c: ["5", "3", "6"], d: ["6", "3", "1"] },
    };
  },
  "both-square": (k) => ({
    points: {
      "1": [-4.5, 2],
      "2": [4.5, 2],
      "3": [-4.5, -2],
      "4": [4.5, -2],
      "5": [k ? -1.6 : 1, 2],
      "6": [k ? -1.6 : 1, -2],
      "7": [k ? -1.6 : 1, 4.4],
      "8": [k ? -1.6 : 1, -4],
    },
    lines: [line("1-2"), line("3-4"), line("7-8")],
    angles: { a: ["2", "5", "7"], b: ["4", "6", "7"] },
    square: ["a", "b"],
  }),
  "on-bisector": (k) => ({
    points: { A: [-4, -2], B: [4, -2], C: [0, k ? 4 : 2.4], D: [0, -2] },
    lines: [line("A-D", { ticks: 1 }), line("D-B", { ticks: 1 }), line("C-D"), line("C-A"), line("C-B")],
    angles: { a: ["A", "D", "C"], b: ["B", "D", "C"] },
    square: ["a", "b"],
  }),

  triangle: (k) => {
    const x = k ? 1.6 : -1.2;
    return {
      points: { A: [x, 2.8], B: [-4.2, -2.8], C: [4.2, -2.8], "1": [-5, 2.8], "2": [5, 2.8] },
      lines: [line("A-B"), line("B-C"), line("C-A"), line("1-2", { added: true })],
      angles: {
        a: ["B", "A", "C"],
        b: ["A", "B", "C"],
        c: ["A", "C", "B"],
        d: ["1", "A", "B"],
        e: ["2", "A", "C"],
      },
    };
  },
  outside: (k) => ({
    points: { A: [k ? 0.6 : -2, 3], B: [-4.6, -2.4], C: [2, -2.4], "1": [5.2, -2.4] },
    lines: [line("A-B"), line("B-1"), line("A-C")],
    angles: { a: ["B", "A", "C"], b: ["A", "B", "C"], c: ["A", "C", "B"], d: ["A", "C", "1"] },
  }),
  third: (k) => {
    const shape: XY[] = [
      [-2.2, -2],
      [2.2, -2],
      [k ? 0.9 : -1.1, 2],
    ];
    const put = (size: number, dx: number, from: number) =>
      Object.fromEntries(shape.map(([x, y], i) => [String(from + i), [x * size + dx, y * size] as XY]));
    return {
      points: { ...put(1.25, -2.9, 1), ...put(0.95, 2.9, 4) },
      lines: [line("1-2"), line("2-3"), line("3-1"), line("4-5"), line("5-6"), line("6-4")],
      angles: {
        a: ["2", "1", "3"],
        b: ["1", "2", "3"],
        c: ["1", "3", "2"],
        d: ["5", "4", "6"],
        e: ["4", "5", "6"],
        f: ["4", "6", "5"],
      },
    };
  },
  "same-sides": (k) => ({
    points: middle(k),
    lines: [line("A-B", { ticks: 1 }), line("A-C", { ticks: 1 }), line("B-C"), line("A-D", { added: true })],
    angles: { a: ["A", "B", "D"], b: ["A", "C", "D"], c: ["B", "A", "D"], d: ["C", "A", "D"] },
  }),
  "same-angles": (k) => ({
    points: middle(k),
    lines: [line("A-B"), line("A-C"), line("B-C"), line("A-D", { added: true })],
    angles: {
      a: ["A", "B", "D"],
      b: ["A", "C", "D"],
      c: ["B", "A", "D"],
      d: ["C", "A", "D"],
      e: ["A", "D", "B"],
      f: ["A", "D", "C"],
    },
  }),
  "right-two": (k) => ({
    points: k
      ? { A: [-3.6, 2.4], B: [3.6, -2.4], C: [-3.6, -2.4] }
      : { A: [-2.6, 3.4], B: [2.6, -3.4], C: [-2.6, -3.4] },
    lines: [line("A-B"), line("B-C"), line("C-A")],
    angles: { a: ["B", "A", "C"], b: ["A", "B", "C"], c: ["A", "C", "B"] },
    square: ["c"],
  }),
  sixty: (k) => ({
    points: k ? { A: at(105, 4), B: at(225, 4), C: at(345, 4) } : { A: at(90, 4), B: at(210, 4), C: at(330, 4) },
    lines: [line("A-B", { ticks: 1 }), line("B-C", { ticks: 1 }), line("C-A", { ticks: 1 })],
    angles: { a: ["B", "A", "C"], b: ["A", "B", "C"], c: ["A", "C", "B"] },
  }),

  sides: (k) => ({
    points: slanted(k),
    lines: [
      line("A-B", { arrows: 1 }),
      line("D-C", { arrows: 1 }),
      line("B-C", { arrows: 2 }),
      line("A-D", { arrows: 2 }),
      line("A-C", { added: true }),
    ],
    angles: { ...FOUR },
  }),
  corners: (k) => ({
    points: slanted(k),
    lines: [
      line("A-B", { arrows: 1 }),
      line("D-C", { arrows: 1 }),
      line("B-C", { arrows: 2 }),
      line("A-D", { arrows: 2 }),
    ],
    angles: { a: ["D", "A", "B"], b: ["A", "B", "C"], c: ["B", "C", "D"] },
  }),
  diagonals: (k) => ({
    points: { ...slanted(k), E: [0, 0] },
    lines: [
      line("A-B", { arrows: 1 }),
      line("D-C", { arrows: 1 }),
      line("B-C", { arrows: 2 }),
      line("A-D", { arrows: 2 }),
      line("A-C"),
      line("B-D"),
    ],
    angles: { a: ["B", "A", "C"], b: ["A", "B", "D"], c: ["D", "C", "A"], d: ["C", "D", "B"] },
  }),
  "test-sides": (k) => ({
    points: slanted(k),
    lines: [
      line("A-B", { ticks: 1 }),
      line("D-C", { ticks: 1 }),
      line("B-C", { ticks: 2 }),
      line("A-D", { ticks: 2 }),
      line("A-C", { added: true }),
    ],
    angles: { ...FOUR },
  }),
  "test-pair": (k) => ({
    points: slanted(k),
    lines: [
      line("A-B", { ticks: 1, arrows: 1 }),
      line("D-C", { ticks: 1, arrows: 1 }),
      line("B-C"),
      line("A-D"),
      line("A-C", { added: true }),
    ],
    angles: { ...FOUR },
  }),
  rectangle: (k) => {
    const [w, h] = k ? [3.6, 2.8] : [4.4, 2.3];
    return {
      points: { A: [-w, -h], B: [w, -h], C: [w, h], D: [-w, h] },
      lines: [line("A-B"), line("B-C"), line("C-D"), line("D-A"), line("A-C"), line("B-D")],
      angles: { a: ["D", "A", "B"], b: ["A", "B", "C"] },
      square: ["a", "b"],
    };
  },
  rhombus: (k) => {
    const [w, h] = k ? [4.2, 3] : [4.8, 2.6];
    return {
      points: { A: [-w, 0], B: [0, -h], C: [w, 0], D: [0, h], E: [0, 0] },
      lines: [
        line("A-B", { ticks: 1 }),
        line("B-C", { ticks: 1 }),
        line("C-D", { ticks: 1 }),
        line("D-A", { ticks: 1 }),
        line("A-C"),
        line("B-D"),
      ],
      angles: { a: ["A", "E", "B"], b: ["A", "E", "D"] },
    };
  },
} satisfies Record<string, (shape: number) => Drawing>;

export type DrawingId = keyof typeof DRAWINGS;

/** How a figure is turned, in degrees, and whether it's flipped first. */
export interface Pose {
  shape: number;
  turn: number;
  flip: boolean;
}
export const SHAPES = [0, 1] as const;
export const TURNS = [0, 90, 180, 270] as const;

/** A proof's figure, turned and flipped. The letters stay with their points. */
export function drawingOf(id: DrawingId, { shape, turn, flip }: Pose): Drawing {
  const drawing: Drawing = DRAWINGS[id](shape);
  const [cos, sin] = [Math.round(Math.cos(rad(turn))), Math.round(Math.sin(rad(turn)))];
  const move = ([x0, y]: XY): XY => {
    const x = flip ? -x0 : x0;
    return [x * cos - y * sin, x * sin + y * cos];
  };
  return {
    ...drawing,
    points: Object.fromEntries(Object.entries(drawing.points).map(([name, p]) => [name, move(p)])),
  };
}

/** The size of an angle, in degrees. */
export function sizeOf({ points, angles }: Drawing, letter: string): number {
  const [p, v, q] = angles[letter].map((n) => points[n]);
  const way = (to: XY) => Math.atan2(to[1] - v[1], to[0] - v[0]);
  const d = Math.abs(((way(p) - way(q)) * 180) / Math.PI);
  return d > 180 ? 360 - d : d;
}
