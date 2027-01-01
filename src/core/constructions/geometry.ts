import type { Extent, Figure, Start, Step, Thing, Which, XY } from "./types";

/*
 * Only + - * / and square roots, which every computer rounds the same way. Sine, cosine and Math.hypot can differ
 * slightly between the browser and the server, so they're not used anywhere in this folder.
 */

const minus = (a: XY, b: XY): XY => [a[0] - b[0], a[1] - b[1]];
const along = (a: XY, d: XY, t: number): XY => [a[0] + t * d[0], a[1] + t * d[1]];
const dot = (a: XY, b: XY) => a[0] * b[0] + a[1] * b[1];
const cross = (a: XY, b: XY) => a[0] * b[1] - a[1] * b[0];
export const gap2 = (a: XY, b: XY) => dot(minus(a, b), minus(a, b));
export const gap = (a: XY, b: XY) => Math.sqrt(gap2(a, b));

/** Closer than this share of the figure's size counts as the same place. */
const SAME = 1e-6;
const TINY = 1e-9;

/** How big a start is: the longest distance between its points. */
export function sizeOf(points: readonly XY[]): number {
  let most = 0;
  for (const a of points) for (const b of points) most = Math.max(most, gap2(a, b));
  return Math.sqrt(most) || 1;
}
export const sameLength = (a: number, b: number, size: number) => Math.abs(a - b) <= SAME * size;
export const samePlace = (a: XY, b: XY, size: number) => gap(a, b) <= SAME * size;

type Line = Extract<Thing, { kind: "line" }>;
type Circle = Extract<Thing, { kind: "circle" }>;

const reaches = (extent: Extent, t: number) => extent === "line" || (t >= -TINY && (extent === "ray" || t <= 1 + TINY));

function lineLine(p: Line, q: Line): XY[] {
  const [u, v] = [minus(p.b, p.a), minus(q.b, q.a)];
  const turn = cross(u, v);
  if (Math.abs(turn) <= TINY * Math.sqrt(dot(u, u) * dot(v, v))) return [];
  const w = minus(q.a, p.a);
  const [s, t] = [cross(w, v) / turn, cross(w, u) / turn];
  return reaches(p.extent, s) && reaches(q.extent, t) ? [along(p.a, u, s)] : [];
}

/** In order along the line, from its first point towards its second. */
function lineCircle(p: Line, q: Circle): (XY | null)[] {
  const u = minus(p.b, p.a);
  const long = dot(u, u);
  if (long === 0) return [];
  const middle = dot(minus(q.center, p.a), u) / long;
  const half2 = (q.r2 - gap2(along(p.a, u, middle), q.center)) / long;
  if (half2 < 0) return [];
  const half = Math.sqrt(half2);
  return [middle - half, middle + half].map((t) => (reaches(p.extent, t) ? along(p.a, u, t) : null));
}

/** Seen from the first center towards the second: the one on the right, then the one on the left. */
function circleCircle(p: Circle, q: Circle): XY[] {
  const u = minus(q.center, p.center);
  const long = dot(u, u);
  if (long <= TINY * TINY * (p.r2 + q.r2)) return [];
  const share = (long + p.r2 - q.r2) / (2 * long);
  const up2 = p.r2 / long - share * share;
  if (up2 < 0) return [];
  const foot = along(p.center, u, share);
  const up = Math.sqrt(up2);
  return [-up, up].map((k) => along(foot, [-u[1], u[0]], k));
}

/** Where two things cross. The order depends only on which is named first, so it stays the same as the figure moves. */
export function crossings(p: Thing | null | undefined, q: Thing | null | undefined): (XY | null)[] {
  if (!p || !q || p.kind === "point" || q.kind === "point") return [];
  if (p.kind === "line") return q.kind === "line" ? lineLine(p, q) : lineCircle(p, q);
  return q.kind === "line" ? lineCircle(q, p) : circleCircle(p, q);
}

/** The nearest place on a line or circle. */
export function onto(shape: Thing, at: XY): XY | null {
  if (shape.kind === "point") return null;
  if (shape.kind === "line") {
    const u = minus(shape.b, shape.a);
    let t = dot(minus(at, shape.a), u) / dot(u, u);
    if (shape.extent !== "line") t = Math.max(0, t);
    if (shape.extent === "segment") t = Math.min(1, t);
    return Number.isFinite(t) ? along(shape.a, u, t) : null;
  }
  const u = minus(at, shape.center);
  const long = dot(u, u);
  return long === 0 ? null : along(shape.center, u, Math.sqrt(shape.r2 / long));
}

const placeOf = (figure: Figure, id: number): XY | null => {
  const thing = figure[id];
  return thing?.kind === "point" ? thing.at : null;
};

function crossingOf(figure: Figure, [i, j]: readonly [number, number], which: Which): XY | null {
  const both = crossings(figure[i], figure[j]);
  if (typeof which === "number") return both[which] ?? null;
  const known = placeOf(figure, which.not);
  if (!known || both.length < 2) return null;
  // Nothing there may mean it's past the end of a segment, and then the known one is the one that is there.
  const far = both.map((x) => (x ? gap2(x, known) : Infinity));
  return both[far[0] >= far[1] ? 0 : 1];
}

function makeLine(figure: Figure, [i, j]: readonly [number, number], extent: Extent): Thing | null {
  const [a, b] = [placeOf(figure, i), placeOf(figure, j)];
  return a && b && gap2(a, b) > 0 ? { kind: "line", a, b, extent } : null;
}
function makeCircle(figure: Figure, id: number, [i, j]: readonly [number, number]): Thing | null {
  const [center, a, b] = [placeOf(figure, id), placeOf(figure, i), placeOf(figure, j)];
  return center && a && b && gap2(a, b) > 0 ? { kind: "circle", center, r2: gap2(a, b) } : null;
}

function makeHalf(figure: Figure, [i, j]: readonly [number, number]): Thing | null {
  const [a, b] = [placeOf(figure, i), placeOf(figure, j)];
  if (!a || !b || gap2(a, b) === 0) return null;
  const middle: XY = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const up: XY = [(a[1] - b[1]) / 2, (b[0] - a[0]) / 2];
  return { kind: "line", a: along(middle, up, -1), b: along(middle, up, 1), extent: "line" };
}
function makeSplit(figure: Figure, id: number, [i, j]: readonly [number, number]): Thing | null {
  const [corner, p, q] = [placeOf(figure, id), placeOf(figure, i), placeOf(figure, j)];
  if (!corner || !p || !q || gap2(corner, p) === 0 || gap2(corner, q) === 0) return null;
  const [u, v] = [minus(p, corner), minus(q, corner)];
  const [far, other] = [Math.sqrt(dot(u, u)), Math.sqrt(dot(v, v))];
  // One step along each side, together, goes along the middle. In a flat angle they cancel, and the middle is straight up.
  const way: XY = [u[0] / far + v[0] / other, u[1] / far + v[1] / other];
  const long = Math.sqrt(dot(way, way));
  const middle: XY = long < SAME ? [-u[1] / far, u[0] / far] : [way[0] / long, way[1] / long];
  return { kind: "line", a: corner, b: along(corner, middle, Math.min(far, other)), extent: "line" };
}

function make(figure: Figure, step: Step): Thing | null {
  let at: XY | null;
  switch (step.make) {
    case "line":
      return makeLine(figure, step.through, "line");
    case "circle":
      return makeCircle(figure, step.center, step.width);
    case "halve":
      return makeHalf(figure, step.between);
    case "split":
      return makeSplit(figure, step.corner, step.sides);
    case "free":
      at = step.at;
      break;
    case "on": {
      const shape = figure[step.of];
      at = shape ? onto(shape, step.at) : null;
      break;
    }
    case "cross":
      at = crossingOf(figure, step.of, step.which);
  }
  return at && { kind: "point", at };
}

/** Does every step on a start, in order. */
export function draw(start: Start, steps: readonly Step[]): Figure {
  const figure: (Thing | null)[] = start.points.map((at) => ({ kind: "point", at }));
  for (const s of start.shapes)
    figure.push(s.make === "line" ? makeLine(figure, s.through, s.extent) : makeCircle(figure, s.center, s.width));
  return redraw(figure, steps);
}
/** Carries on from what's already drawn. */
export function redraw(drawn: Figure, steps: readonly Step[]): Figure {
  const figure = [...drawn];
  for (const step of steps) figure.push(make(figure, step));
  return figure;
}

/** Whether a start's points can go here: nothing crosses a line it has to stay on one side of, or comes too near it. */
export function keepsSide({ points: from, side }: Start, points: readonly XY[]): boolean {
  if (!side) return true;
  /** How far the third point is to the left of the line, as a share of how far apart the other two are. */
  const left = (at: readonly XY[]) => {
    const [a, b, c] = side.map((id) => at[id]);
    return cross(minus(b, a), minus(c, a)) / gap2(a, b);
  };
  const [was, is] = [left(from), left(points)];
  return Math.abs(is) > 0.05 && was > 0 === is > 0;
}

/** The number of the first thing a student makes. */
export const givenCount = (start: Start) => start.points.length + start.shapes.length;

/** The numbers a step uses. */
export function usedBy(step: Step): number[] {
  switch (step.make) {
    case "free":
      return [];
    case "on":
      return [step.of];
    case "line":
      return [...step.through];
    case "halve":
      return [...step.between];
    case "split":
      return [step.corner, ...step.sides];
    case "circle":
      return [step.center, ...step.width];
    case "cross":
      return [...step.of, ...(typeof step.which === "object" ? [step.which.not] : [])];
  }
}

/** Everything these depend on, themselves included. */
export function behind(start: Start, steps: readonly Step[], ids: readonly number[]): Set<number> {
  const first = givenCount(start);
  const found = new Set<number>();
  const visit = (id: number) => {
    if (found.has(id)) return;
    found.add(id);
    if (id >= first) usedBy(steps[id - first]).forEach(visit);
  };
  ids.forEach(visit);
  return found;
}
