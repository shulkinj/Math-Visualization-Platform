import { type Cell, type Direction, directionToWorld } from "./grid";
import { add, compose, cross, normalizeQuat, NO_TURN, type Quat, rotate, sub, turn, UP, type Vec3 } from "./math";

/** A box anywhere in the world. `size` is measured along the box's own sides, before it's turned. */
export interface Box {
  center: Vec3;
  quaternion: Quat;
  size: Vec3;
}

export interface Pose {
  center: Vec3;
  quaternion: Quat;
}

/** The line a box tips over: any point on it, and which way it runs. */
export interface Hinge {
  pivot: Vec3;
  axis: Vec3;
}

/** Turns a box by `angle` radians about the line through `pivotEdge` along the unit `axis`. */
export function rollAboutEdge(box: Pose, pivotEdge: Vec3, axis: Vec3, angle: number): Pose {
  const q = turn(axis, angle);
  return {
    center: add(pivotEdge, rotate(q, sub(box.center, pivotEdge))),
    quaternion: normalizeQuat(compose(q, box.quaternion)),
  };
}

/** How far the box reaches from its center along each world direction, however it's turned. */
export function halfExtents({ quaternion, size }: Pick<Box, "quaternion" | "size">): Vec3 {
  const sides = [0, 1, 2].map((i) =>
    rotate(quaternion, [i === 0 ? size[0] / 2 : 0, i === 1 ? size[1] / 2 : 0, i === 2 ? size[2] / 2 : 0]),
  );
  return [0, 1, 2].map((k) => sides.reduce((sum, s) => sum + Math.abs(s[k]), 0)) as unknown as Vec3;
}

export const lowestPoint = (box: Box): number => box.center[1] - halfExtents(box)[1];

/** The bottom edge on the side it's heading for. Turning by +90° about `axis` rolls it that way. */
export function hingeToward(box: Box, direction: Direction): Hinge {
  const d = directionToWorld(direction);
  const h = halfExtents(box);
  return {
    pivot: [box.center[0] + d[0] * h[0], box.center[1] - h[1], box.center[2] + d[2] * h[2]],
    axis: cross(UP, d).map((n) => n + 0) as unknown as Vec3,
  };
}

const EXACT = [0, 0.5, Math.SQRT1_2, 1];
const tidy = (n: number) => Math.sign(n) * EXACT.reduce((best, e) => (Math.abs(Math.abs(n) - e) < Math.abs(Math.abs(n) - best) ? e : best)) + 0; // prettier-ignore

/** Where the box rests after a quarter roll. Rounding errors are cleared, so thousands of rolls don't drift. */
export function rollBox(box: Box, direction: Direction): Box {
  const { pivot, axis } = hingeToward(box, direction);
  const end = rollAboutEdge(box, pivot, axis, Math.PI / 2);
  return {
    size: box.size,
    center: end.center.map((n) => Math.round(n * 1e9) / 1e9 + 0) as unknown as Vec3,
    quaternion: end.quaternion.map(tidy) as unknown as Quat,
  };
}

/** The cells under a box that's lying flat on one of its faces, west to east, then south to north. */
export function cellsUnder(box: Box): Cell[] {
  const h = halfExtents(box);
  const [x0, x1] = [Math.round(box.center[0] - h[0] + 0.5), Math.round(box.center[0] + h[0] - 0.5)];
  const [y0, y1] = [Math.round(-box.center[2] - h[2] + 0.5), Math.round(-box.center[2] + h[2] - 0.5)];
  const cells: Cell[] = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) cells.push({ x: x + 0, y: y + 0 });
  return cells;
}

/** A box standing upright on one cell. The default is a 1×1×2 block. */
export const standingBox = (cell: Cell, size: Vec3 = [1, 2, 1]): Box => ({
  center: [cell.x + 0, size[1] / 2, 0 - cell.y],
  quaternion: NO_TURN,
  size,
});
