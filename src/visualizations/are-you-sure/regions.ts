/*
 * Dots on a circle, with every pair joined. The regions are found by cutting the disc along each line, so counting them
 * is counting what's drawn. Angles are in degrees, and the circle has radius 1.
 */
export type Point = readonly [number, number];

export const MOST_DOTS = 6;
/** Uneven on purpose. Evenly spaced, three lines would cross at one point and lose a region. */
export const START = [123, 351, 237, 43, 284, 173] as const;
/** The smallest region anyone should have to see. The whole circle is π. */
const LEAST_AREA = 0.006;
/** The closest two dots may be, in degrees. */
const LEAST_GAP = 18;
const NUDGE = 3;

export const turn = (a: number) => ((a % 360) + 360) % 360;
export const pointAt = (a: number): Point => [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)];
export const linesOf = (angles: readonly number[]): [Point, Point][] =>
  angles.flatMap((a, i) => angles.slice(i + 1).map((b): [Point, Point] => [pointAt(a), pointAt(b)]));

export const areaOf = (shape: readonly Point[]) =>
  Math.abs(
    shape.reduce(
      (sum, [x, y], i) => sum + x * shape[(i + 1) % shape.length][1] - shape[(i + 1) % shape.length][0] * y,
      0,
    ),
  ) / 2;

export const middleOf = (shape: readonly Point[]): Point => {
  let [x, y, all] = [0, 0, 0];
  shape.forEach(([x0, y0], i) => {
    const [x1, y1] = shape[(i + 1) % shape.length];
    const cross = x0 * y1 - x1 * y0;
    x += (x0 + x1) * cross;
    y += (y0 + y1) * cross;
    all += cross;
  });
  return [x / (3 * all), y / (3 * all)];
};

/** The part of a shape on one side of the line through a and b. Every shape here is convex, so one piece is left. */
function keep(shape: readonly Point[], a: Point, b: Point, side: 1 | -1): Point[] {
  const height = ([x, y]: Point) => side * ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]));
  const out: Point[] = [];
  shape.forEach((p, i) => {
    const q = shape[(i + 1) % shape.length];
    const [h, k] = [height(p), height(q)];
    if (h >= -1e-12) out.push(p);
    if ((h > 1e-12 && k < -1e-12) || (h < -1e-12 && k > 1e-12)) {
      const t = h / (h - k);
      out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
    }
  });
  return out;
}

/** Every region the lines cut the circle into. */
export function regionsOf(angles: readonly number[]): Point[][] {
  const rim = [...new Set([...Array.from({ length: 120 }, (_, i) => i * 3), ...angles.map(turn)])];
  let shapes: Point[][] = [rim.sort((a, b) => a - b).map(pointAt)];
  for (const [a, b] of linesOf(angles))
    shapes = shapes.flatMap((s) =>
      [keep(s, a, b, 1), keep(s, a, b, -1)].filter((x) => x.length > 2 && areaOf(x) > 1e-9),
    );
  return shapes;
}

const gap = (a: number, b: number) => Math.min(turn(a - b), turn(b - a));

/**
 * With no three lines through one point, every line adds a region and so does every crossing. Four dots make one
 * crossing. Used only to notice a lost region, never to say how many there are.
 */
const noneLost = (n: number) => 1 + (n * (n - 1)) / 2 + (n * (n - 1) * (n - 2) * (n - 3)) / 24;

/** Whether no region is lost, and every one is big enough to see. Close to a triple crossing, one is tiny. */
export function isClear(angles: readonly number[]): boolean {
  if (angles.some((a, i) => angles.some((b, j) => i !== j && gap(a, b) < LEAST_GAP))) return false;
  const regions = regionsOf(angles);
  return regions.length === noneLost(angles.length) && regions.every((r) => areaOf(r) >= LEAST_AREA);
}

/** Adds a dot in its usual place, or if the others have moved, wherever leaves the smallest region largest. */
export function addDot(angles: readonly number[]): number[] {
  const usual = [...angles, START[angles.length]];
  if (isClear(usual)) return usual;
  let best = usual;
  let most = -1;
  for (let a = 0; a < 360; a += 2) {
    if (angles.some((b) => gap(a, b) < LEAST_GAP)) continue;
    const least = Math.min(...regionsOf([...angles, a]).map(areaOf));
    if (least > most) [best, most] = [[...angles, a], least];
  }
  return best;
}

/** Moves a dot, or gives the same dots back if that would make a region too small to see. */
export function moveDot(angles: readonly number[], i: number, to: number): readonly number[] {
  const moved = angles.map((a, j) => (j === i ? turn(to) : a));
  return isClear(moved) ? moved : angles;
}

/** Moves a dot a little, stepping over places that would lose a region. It never passes another dot. */
export function nudgeDot(angles: readonly number[], i: number, way: 1 | -1): readonly number[] {
  for (let by = NUDGE; by < 60; by += NUDGE) {
    const to = angles[i] + way * by;
    if (angles.some((b, j) => j !== i && gap(to, b) < LEAST_GAP)) return angles;
    const moved = moveDot(angles, i, to);
    if (moved !== angles) return moved;
  }
  return angles;
}

/** One line for every two dots. */
export const linesFor = (dots: number) => (dots * (dots - 1)) / 2;
/** One crossing for every four dots, because only one of the ways to join four in twos crosses inside. */
export const crossingsFor = (dots: number) => (dots * (dots - 1) * (dots - 2) * (dots - 3)) / 24;
