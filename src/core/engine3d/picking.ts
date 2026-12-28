import { project, type Ray, rayThrough, type View } from "./camera";
import { type Cell, worldToCell } from "./grid";
import type { Rect } from "./layout";
import { add, dot, type Quat, rotate, scale, sub, type Vec3 } from "./math";
import { type Entity, place, type Placed } from "./scene";
import type { Override } from "./timeline";

/** Where a ray meets the level plane at `height`, or null if it never does. */
export function meetPlane({ origin, direction }: Ray, height = 0): Vec3 | null {
  if (Math.abs(direction[1]) < 1e-9) return null;
  const t = (height - origin[1]) / direction[1];
  return t < 0 ? null : add(origin, scale(direction, t));
}

/** The cell under a point on the screen. `x`, `y` and the panel are in the same pixels, from the top left. */
export function pickCell(view: View, panel: Rect, x: number, y: number, height = 0): Cell | null {
  if (!(panel.width > 0 && panel.height > 0)) return null;
  const across = ((x - panel.x) / panel.width) * 2 - 1;
  const up = 1 - ((y - panel.y) / panel.height) * 2;
  const hit = meetPlane(rayThrough(view, panel.width / panel.height, across, up), height);
  return hit && worldToCell(hit);
}

/** How far along a ray it enters a box, or null if it misses. For a ball, `round` is true. */
function enters(ray: Ray, at: Placed, size: Vec3, round: boolean): number | null {
  const [x, y, z, w] = at.quaternion;
  const back: Quat = [-x, -y, -z, w];
  // In the shape's own space, where it's 1 wide each way.
  const shrink = (v: Vec3): Vec3 => {
    const r = rotate(back, v);
    return [0, 1, 2].map((i) => r[i] / Math.max(1e-6, Math.abs(size[i] * at.scale[i]))) as unknown as Vec3;
  };
  const [o, d] = [shrink(sub(ray.origin, at.position)), shrink(ray.direction)];
  if (round) {
    const [a, b, c] = [dot(d, d), dot(o, d), dot(o, o) - 0.25];
    const inside = b * b - a * c;
    return inside < 0 ? null : Math.max(0, (-b - Math.sqrt(inside)) / a);
  }
  let [near, far] = [0, Infinity];
  for (const i of [0, 1, 2] as const) {
    if (Math.abs(d[i]) < 1e-12) {
      if (Math.abs(o[i]) > 0.5) return null;
      continue;
    }
    const [a, b] = [(-0.5 - o[i]) / d[i], (0.5 - o[i]) / d[i]];
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  return near <= far ? near : null;
}

/** How close a finger has to land to something small, in CSS pixels. */
export const TOUCH = 22;

/**
 * The solid under a point on the screen, out of those marked `pickable`: the nearest one it's on, or else the closest
 * within reach of a fingertip.
 */
export function pickEntity(
  view: View,
  panel: Rect,
  x: number,
  y: number,
  entities: Iterable<Entity>,
  overrides?: ReadonlyMap<string, Override>,
): string | null {
  if (!(panel.width > 0 && panel.height > 0)) return null;
  const aspect = panel.width / panel.height;
  const [px, py] = [x - panel.x, y - panel.y];
  const ray = rayThrough(view, aspect, (px / panel.width) * 2 - 1, 1 - (py / panel.height) * 2);
  let on: { id: string; away: number } | null = null;
  let near: { id: string; away: number } | null = null;
  for (const e of entities) {
    if (e.kind !== "solid" || !e.pickable) continue;
    const at = place(e, overrides?.get(e.id));
    if (at.opacity <= 0) continue;
    const away = enters(ray, at, e.size, e.shape === "sphere");
    if (away !== null && (!on || away < on.away)) on = { id: e.id, away };
    const p = project(view, aspect, at.position);
    if (!p) continue;
    const off = Math.hypot(((p[0] + 1) / 2) * panel.width - px, ((1 - p[1]) / 2) * panel.height - py);
    if (off <= TOUCH && (!near || off < near.away)) near = { id: e.id, away: off };
  }
  return (on ?? near)?.id ?? null;
}
