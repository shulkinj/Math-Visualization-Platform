import { type Direction, DIRECTIONS } from "./grid";
import { add, cross, damping, dot, mix, normalize, RAD, scale, sub, type Vec3 } from "./math";

export interface Bounds {
  min: Vec3;
  max: Vec3;
}

/**
 * What the camera should show. Angles are in degrees. At yaw 0 it looks north, so north is up on the screen;
 * yaw turns it counterclockwise as seen from above. Pitch 90 looks straight down.
 */
export interface CameraSpec {
  projection?: "orthographic" | "perspective";
  yaw?: number;
  pitch?: number;
  /** How wide a perspective camera sees, top to bottom. */
  fov?: number;
  /**
   * What to fit on screen: a box, or several. Leave it out to fit one box around the scene's tiles. For a board that
   * is turned or full of gaps, one box for each tile gets closer.
   */
  fit?: Bounds | readonly Bounds[];
  /** The share of the panel to leave empty at the edges, from 0 to 1. */
  margin?: number;
  /** 2 is twice as close. */
  zoom?: number;
  /** Keeps an entity in the middle. `damping` is how fast it catches up: about 4 is gentle, 0 is instant. */
  follow?: { entity: string; damping?: number };
  /**
   * Lets people drag to look around, at most this many degrees each way. `Infinity` lets them go all the way around.
   * The camera stays above the floor unless `under` is true.
   */
  orbit?: { yaw: number; pitch: number; under?: boolean };
  /** Seconds to ease here from the camera before. */
  transition?: number;
}

/** A camera with everything worked out. An orthographic one has a `fov` of 0, so any two can be blended. */
export interface View {
  target: Vec3;
  yaw: number;
  pitch: number;
  /** Half the height of what's visible at the target, in cells. */
  halfHeight: number;
  fov: number;
}

export const DEFAULT_PITCH = 58;
export const DEFAULT_FOV = 32;
export const DEFAULT_MARGIN = 0.06;
/** Narrower than this is drawn as orthographic. */
const FLAT = 0.5;

export const isFlat = (view: View): boolean => view.fov < FLAT;

/** The camera's own directions: right and up on the screen, and forward into it. */
export function axesOf({ yaw, pitch }: Pick<View, "yaw" | "pitch">): { right: Vec3; up: Vec3; forward: Vec3 } {
  const [y, p] = [yaw * RAD, pitch * RAD];
  const forward: Vec3 = [-Math.sin(y) * Math.cos(p), -Math.sin(p), -Math.cos(y) * Math.cos(p)];
  const right: Vec3 = [Math.cos(y), 0, -Math.sin(y)];
  return { right, up: cross(right, forward), forward };
}

const tanHalf = (fov: number) => Math.tan((fov * RAD) / 2);

/** How far the camera is from its target. For an orthographic one it makes no difference, so it's just far enough back. */
export const distanceOf = (view: View): number =>
  isFlat(view) ? 60 + view.halfHeight * 2 : view.halfHeight / tanHalf(view.fov);

export const positionOf = (view: View): Vec3 => sub(view.target, scale(axesOf(view).forward, distanceOf(view)));

const corners = ({ min, max }: Bounds): Vec3[] =>
  [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2]]);

/** The closest camera that shows all of `bounds`, centered, inside the margin. `aspect` is width over height. */
export function fitView(spec: CameraSpec, bounds: Bounds | readonly Bounds[], aspect: number): View {
  const { yaw = 0, pitch = DEFAULT_PITCH, margin = DEFAULT_MARGIN, zoom = 1 } = spec;
  const fov = spec.projection === "perspective" ? (spec.fov ?? DEFAULT_FOV) : 0;
  const { right, up, forward } = axesOf({ yaw, pitch });
  const room = Math.max(0.05, 1 - margin);
  const boxes = "min" in bounds ? [bounds] : bounds;
  const points = boxes.flatMap(corners);
  const end = (best: (...n: number[]) => number) => [0, 1, 2].map((k) => best(...points.map((p) => p[k]))) as unknown as Vec3; // prettier-ignore
  let target = mix(end(Math.min), end(Math.max), 0.5);
  let halfHeight = 1;
  // An orthographic fit is right the first time. With perspective, moving the target changes what's in view a little.
  for (let i = 0; i < (fov ? 8 : 2); i++) {
    const view: View = { target, yaw, pitch, halfHeight: 1, fov };
    const seen = points.map((p) => {
      const d = sub(p, target);
      return [dot(d, right), dot(d, up), dot(d, forward)];
    });
    if (fov) {
      const tan = tanHalf(fov) * room;
      const distance = Math.max(...seen.map(([x, y, z]) => Math.max(Math.abs(x) / aspect, Math.abs(y)) / tan - z));
      halfHeight = Math.max(1e-3, distance * tanHalf(fov));
    } else halfHeight = Math.max(1e-3, ...seen.map(([x, y]) => Math.max(Math.abs(x) / aspect, Math.abs(y)) / room));
    if (i === (fov ? 7 : 1)) break;
    const flat = points.map((p) => project({ ...view, halfHeight }, aspect, p)).filter((q) => q !== null);
    const middle = (k: 0 | 1) => (Math.min(...flat.map((q) => q[k])) + Math.max(...flat.map((q) => q[k]))) / 2;
    target = add(target, add(scale(right, middle(0) * halfHeight * aspect), scale(up, middle(1) * halfHeight)));
  }
  return { target, yaw, pitch, halfHeight: halfHeight / zoom, fov };
}

/** Where a point lands: x and y from -1 to 1 across the panel (y up), and its depth. Null if it's behind the camera. */
export function project(view: View, aspect: number, p: Vec3): Vec3 | null {
  const { right, up, forward } = axesOf(view);
  const d = sub(p, view.target);
  const depth = distanceOf(view) + dot(d, forward);
  if (depth <= 0) return null;
  const half = isFlat(view) ? view.halfHeight : depth * tanHalf(view.fov);
  return [dot(d, right) / (half * aspect), dot(d, up) / half, depth];
}

export interface Ray {
  origin: Vec3;
  direction: Vec3;
}

/** The line of sight through a point of the panel, with x and y from -1 to 1. */
export function rayThrough(view: View, aspect: number, x: number, y: number): Ray {
  const { right, up, forward } = axesOf(view);
  const across = add(scale(right, x * view.halfHeight * aspect), scale(up, y * view.halfHeight));
  const eye = positionOf(view);
  if (isFlat(view)) return { origin: add(eye, across), direction: forward };
  return { origin: eye, direction: normalize(add(scale(forward, distanceOf(view)), across)) };
}

/** Moves toward `target`, faster the further away it is. The result doesn't depend on the frame rate. */
export const followPoint = (from: Vec3, target: Vec3, rate: number, dt: number): Vec3 =>
  rate > 0 ? mix(from, target, damping(rate, dt)) : target;

/** Between two cameras, turning the short way around. */
export function blendViews(a: View, b: View, t: number): View {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const between = (x: number, y: number) => x + (y - x) * t;
  const around = ((((b.yaw - a.yaw) % 360) + 540) % 360) - 180;
  return {
    target: mix(a.target, b.target, t),
    yaw: a.yaw + around * t,
    pitch: between(a.pitch, b.pitch),
    halfHeight: between(a.halfHeight, b.halfHeight),
    fov: between(a.fov, b.fov),
  };
}

export type ScreenDirection = "right" | "up" | "left" | "down";
const SCREEN: readonly ScreenDirection[] = ["right", "up", "left", "down"];

/** Which way on the board an on-screen arrow points, for a camera turned by `yaw` degrees. */
export function screenDirToWorld(direction: ScreenDirection, yaw: number): Direction {
  const quarter = Math.round(yaw / 90);
  return DIRECTIONS[(((SCREEN.indexOf(direction) + quarter) % 4) + 4) % 4];
}
