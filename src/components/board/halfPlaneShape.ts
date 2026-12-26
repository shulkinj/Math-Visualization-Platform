/**
 * Shapes for drawing half-planes. Drawing only: which points count is always decided by the exact tests in core/math.
 * A plane being drawn is a point on its boundary and the angle that points into it, so it can turn smoothly.
 */
import { satisfiesAll, valueAt, type HalfPlane, type LatticePoint } from "../../core/math";

export type XY = readonly [x: number, y: number];

export interface DrawnPlane {
  x: number;
  y: number;
  /** Which way is in, in radians, at right angles to the boundary. */
  angle: number;
}

export const drawnPlane = ({ stake: [x, y], dir, side }: HalfPlane): DrawnPlane => ({
  x,
  y,
  angle: Math.atan2(side * dir.run, -side * dir.rise),
});

/** How far inside the plane a point is. Negative is outside. */
const depth = (h: DrawnPlane, [x, y]: XY) => (x - h.x) * Math.cos(h.angle) + (y - h.y) * Math.sin(h.angle);

export const boxShape = (half: number): XY[] => [
  [-half, -half],
  [half, -half],
  [half, half],
  [-half, half],
];

export const discShape = ([cx, cy]: XY, radius: number, corners = 72): XY[] =>
  Array.from({ length: corners }, (_, i) => {
    const a = (i / corners) * 2 * Math.PI;
    return [cx + radius * Math.cos(a), cy + radius * Math.sin(a)];
  });

/** The part of a convex shape inside a plane. */
export function clipTo(shape: readonly XY[], h: DrawnPlane): XY[] {
  const out: XY[] = [];
  shape.forEach((p, i) => {
    const q = shape[(i + 1) % shape.length];
    const [a, b] = [depth(h, p), depth(h, q)];
    if (a >= 0) out.push(p);
    if (a >= 0 !== b >= 0) {
      const t = a / (a - b);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  });
  return out;
}

export const clipToAll = (shape: readonly XY[], planes: readonly DrawnPlane[]): XY[] =>
  planes.reduce<XY[]>((s, h) => clipTo(s, h), [...shape]);

/** The part of a plane's boundary that crosses a convex shape, or null if it misses. */
export function boundaryIn(shape: readonly XY[], h: DrawnPlane): [XY, XY] | null {
  const hits: XY[] = [];
  shape.forEach((p, i) => {
    const q = shape[(i + 1) % shape.length];
    const [a, b] = [depth(h, p), depth(h, q)];
    if (a >= 0 === b >= 0) return;
    const t = a / (a - b);
    hits.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
  });
  return hits.length < 2 ? null : [hits[0], hits[1]];
}

export interface BoundaryPoint {
  at: LatticePoint;
  /** Drawn filled if the inequality includes it, hollow if not. */
  included: boolean;
}

/**
 * The whole-number points on the edge of a region, inside a square of the given half-size and, if there is one, a
 * circle. With two half-planes, points on one line that the other cuts off aren't on the region's edge.
 */
export function boundaryPoints(
  planes: readonly HalfPlane[],
  half: number,
  circle?: { center: LatticePoint; radius: number },
): BoundaryPoint[] {
  const out = new Map<string, BoundaryPoint>();
  for (const h of planes) {
    const { rise, run } = h.dir;
    let g = Math.abs(rise);
    for (let r = run; r;) [g, r] = [r, g % r];
    const [dx, dy] = [run / (g || 1), rise / (g || 1)];
    const steps = 2 * half + 1;
    for (let k = -steps; k <= steps; k++) {
      const p: LatticePoint = [h.stake[0] + k * dx + 0, h.stake[1] + k * dy + 0];
      if (Math.abs(p[0]) > half || Math.abs(p[1]) > half) continue;
      if (circle && (p[0] - circle.center[0]) ** 2 + (p[1] - circle.center[1]) ** 2 > circle.radius ** 2) continue;
      if (planes.some((o) => o.side * valueAt(o, p) < 0)) continue;
      out.set(p.join(), { at: p, included: satisfiesAll(planes, p) });
    }
  }
  return [...out.values()];
}
