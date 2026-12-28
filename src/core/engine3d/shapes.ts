import { add, cross, dot, length, normalize, rotate, scale, sub, type Vec3 } from "./math";
import type { PathEntity, Placed } from "./scene";

/** Shapes a solid can have. Each just fills its `size`. A prism stands on its triangle. */
export const SHAPES = ["box", "sphere", "cylinder", "cone", "prism"] as const;
export type Shape = (typeof SHAPES)[number];

/** Corners, and which corners go around each flat face. */
export interface Poly {
  vertices: readonly Vec3[];
  faces: readonly (readonly number[])[];
}

/** A triangular prism in a 1×1×1 box, pointing north. */
export const PRISM: Poly = {
  vertices: [-0.5, 0.5].flatMap((y): Vec3[] => [[-0.5, y, 0.5], [0.5, y, 0.5], [0, y, -0.5]]), // prettier-ignore
  faces: [[0, 1, 2], [3, 4, 5], [0, 1, 4, 3], [1, 2, 5, 4], [2, 0, 3, 5]], // prettier-ignore
};

export const middleOf = (points: readonly Vec3[]): Vec3 =>
  scale(points.reduce(add, [0, 0, 0]), 1 / Math.max(1, points.length));

/** Which way a flat face looks: away from the middle of the shape. */
export function outward(poly: Poly, face: readonly number[], middle = middleOf(poly.vertices)): Vec3 {
  const at = face.map((i) => poly.vertices[i]);
  // Every corner counts, so three that happen to be in a line don't matter.
  const normal = at.reduce<Vec3>((sum, p, i) => add(sum, cross(p, at[(i + 1) % at.length])), [0, 0, 0]);
  const n = normalize(normal);
  return dot(n, sub(middleOf(at), middle)) < 0 ? scale(n, -1) : n;
}

/** Which corners are joined by an edge, each pair once and the smaller number first. For a game played on a solid. */
export function edgesOf({ faces }: Pick<Poly, "faces">): [number, number][] {
  const seen = new Map<string, [number, number]>();
  for (const face of faces)
    face.forEach((a, i) => {
      const b = face[(i + 1) % face.length];
      const pair: [number, number] = a < b ? [a, b] : [b, a];
      seen.set(pair.join(), pair);
    });
  return [...seen.values()];
}

/** Where a point of an entity is in the world. */
export const toWorld = (at: Placed, p: Vec3): Vec3 =>
  add(at.position, rotate(at.quaternion, [p[0] * at.scale[0], p[1] * at.scale[1], p[2] * at.scale[2]]));

export type Segment = readonly [from: Vec3, to: Vec3];

/**
 * The part of a path that shows now, as straight pieces, with two more for an arrowhead. `tail` and `progress` are
 * shares of its length, so a timeline can draw it out, or send a short pulse along it.
 */
export function pathSegments(path: PathEntity, at: Placed): Segment[] {
  const points = path.points.map((p) => toWorld(at, p));
  const lengths = points.slice(1).map((p, i) => length(sub(p, points[i])));
  const whole = lengths.reduce((a, b) => a + b, 0);
  const [from, to] = [Math.max(0, at.tail) * whole, Math.min(1, at.progress) * whole];
  if (!(to > from)) return [];
  const out: Segment[] = [];
  let passed = 0;
  lengths.forEach((long, i) => {
    const [a, b] = [Math.max(0, from - passed), Math.min(long, to - passed)];
    passed += long;
    if (b - a <= 1e-9) return;
    const way = scale(sub(points[i + 1], points[i]), 1 / long);
    out.push([add(points[i], scale(way, a)), add(points[i], scale(way, b))]);
  });
  const last = out.at(-1);
  if (path.arrow && last) {
    const [, tip] = last;
    const back = normalize(sub(last[0], tip));
    const side = cross(back, Math.abs(back[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]);
    const size = Math.min(0.32, (to - from) * 0.5);
    for (const k of [1, -1])
      out.push([add(tip, scale(normalize(add(back, scale(normalize(side), k * 0.8))), size)), tip]);
  }
  return out;
}

/** Whether a path lies along the floor, so its glow should lie flat too. */
export const lies = ({ points }: PathEntity): boolean =>
  points.every((p) => Math.abs(p[1] - points[0][1]) < 1e-6 && p[1] < 0.2);
