import type { Bounds } from "./camera";
import { type Cell, cellToWorld, type Direction } from "./grid";
import { NO_TURN, ONE, type Quat, type Vec3, ZERO } from "./math";
import { type Box, halfExtents } from "./roll";
import { type Shape, toWorld } from "./shapes";
import type { Override } from "./timeline";

export interface Transform {
  position?: Vec3;
  quaternion?: Quat;
  scale?: Vec3;
}

/**
 * Pictures the engine can put on a box or a tile. The first eight are easy to tell apart at a glance, so use them for
 * players: never color alone. The rest are for floors. `cracks`, `hatch` and `chevrons` join up from tile to tile.
 */
export const MARKS = [
  "circle", "square", "triangle", "diamond", "star", "plus", "moon", "hexagon",
  "arrow", "chevrons", "hatch", "cracks", "target", "swirl", "split", "bolt",
] as const; // prettier-ignore
export type Mark = (typeof MARKS)[number];

/** Colors are hex, as in the theme. */
export interface Material {
  color?: string;
  /** Color of the glowing edges. */
  edge?: string;
  /** 0 for no edge lines, 1 for the usual glow. */
  edgeStrength?: number;
  /** How much it shines by itself: 0 is matte. */
  emissive?: number;
  /** 0 to 1. */
  opacity?: number;
  /** A picture on every side of a box, or on top of a tile. Other shapes don't show one. */
  mark?: Mark;
  /** White by default. */
  markColor?: string;
  /** Which way a tile's mark points. North by default. */
  facing?: Direction;
  /** How fast a tile's mark slides the way it's facing, in cells a second, as on a conveyor. */
  flow?: number;
}

interface EntityBase {
  id: string;
  transform?: Transform;
  material?: Material;
  /** Default true. */
  visible?: boolean;
  /**
   * Goes wherever this other entity goes, and fades with it, such as a name over a block or a flag it carries. Its own
   * position is then how far it is from the other one's middle. It doesn't turn with it. The other can't be attached too.
   */
  attachTo?: string;
  /** Whether a click can land on it, for `onPickEntity`. For solids. */
  pickable?: boolean;
}

/** How one kind of tile looks. The engine knows nothing of what a kind means. */
export interface TileKind extends Material {
  /** How thick the slab is, in cells. Its top is at height 0. */
  height?: number;
  /** Raises or lowers the top. */
  top?: number;
  /** How wide the slab is. Less than 1 leaves a gap between neighbors. */
  width?: number;
  /** What to call it in a description, such as "goal". Plain floor needs no name. */
  label?: string;
}

/** A floor of slabs. A cell with no tile is a hole. */
export interface TilesEntity extends EntityBase {
  kind: "tiles";
  tiles: readonly (Cell & { kind: string })[];
  kinds: Readonly<Record<string, TileKind>>;
}
/** A box or another simple shape, centered on its position. */
export interface SolidEntity extends EntityBase {
  kind: "solid";
  size: Vec3;
  /** A box by default. */
  shape?: Shape;
}
/** Any solid with flat faces, such as a dodecahedron. Its faces must be convex. An `opacity` below 1 shows its far side. */
export interface MeshEntity extends EntityBase {
  kind: "mesh";
  vertices: readonly Vec3[];
  /** For each face, the numbers of its corners, in order around it. */
  faces: readonly (readonly number[])[];
}
/** A glowing line through some points, for beams, routes and arrows. `emissive` sets its brightness, 1 by default. */
export interface PathEntity extends EntityBase {
  kind: "path";
  points: readonly Vec3[];
  /** How wide its glow is, in cells. */
  width?: number;
  /** Ends in an arrowhead. */
  arrow?: boolean;
}
/** A glowing ring on the floor with a beam of light, for goals. `emissive` sets its brightness, 1 by default. */
export interface BeaconEntity extends EntityBase {
  kind: "beacon";
  radius?: number;
  height?: number;
}
/** Words or math that float over a place. Drawn in HTML, so it's always sharp and faces you. */
export interface LabelEntity extends EntityBase {
  kind: "label";
  text: string;
  /** Set the text as LaTeX. */
  tex?: boolean;
  /** In CSS pixels. */
  size?: number;
}
export type Entity = TilesEntity | SolidEntity | MeshEntity | PathEntity | BeaconEntity | LabelEntity;
export type EntityKind = Entity["kind"];
export type Scene = readonly Entity[];

/** An overridable name for one tile, so a timeline can make it glow, sink or fade. Its position is the slab's top. */
export const tileId = (entity: string, { x, y }: Cell): string => `${entity}/${x},${y}`;

export const solidFrom = (id: string, box: Box, material?: Material): SolidEntity => ({
  id,
  kind: "solid",
  size: box.size,
  transform: { position: box.center, quaternion: box.quaternion },
  material,
});

/** An entity as it stands right now: the scene, with the timeline's changes on top. */
export interface Placed {
  position: Vec3;
  quaternion: Quat;
  scale: Vec3;
  opacity: number;
  emissive: number;
  /** How much of a path shows: from `tail` to `progress`, as shares of its length. */
  progress: number;
  tail: number;
}

export function place(entity: Entity, over?: Override): Placed {
  const { transform: t, material: m } = entity;
  return {
    position: over?.position ?? t?.position ?? ZERO,
    quaternion: over?.quaternion ?? t?.quaternion ?? NO_TURN,
    scale: over?.scale ?? t?.scale ?? ONE,
    opacity: entity.visible === false ? 0 : (over?.opacity ?? m?.opacity ?? 1),
    emissive: over?.emissive ?? m?.emissive ?? (entity.kind === "beacon" || entity.kind === "path" ? 1 : 0),
    progress: over?.progress ?? 1,
    tail: over?.tail ?? 0,
  };
}

export interface SceneDiff {
  added: Entity[];
  updated: Entity[];
  removed: string[];
}

/** Whether two pieces of plain data are the same all the way down. */
export function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>];
  const names = Object.keys(x);
  return names.length === Object.keys(y).length && names.every((n) => n in y && same(x[n], y[n]));
}

/** What to change to get from one scene to another. Entities that are equal are left alone, even if they're new objects. */
export function diffScene(before: ReadonlyMap<string, Entity>, after: Scene): SceneDiff {
  const diff: SceneDiff = { added: [], updated: [], removed: [] };
  const seen = new Set<string>();
  for (const entity of after) {
    if (seen.has(entity.id)) throw new Error(`Two entities are called "${entity.id}"`);
    seen.add(entity.id);
    const old = before.get(entity.id);
    if (!old) diff.added.push(entity);
    else if (old.kind !== entity.kind) {
      diff.removed.push(entity.id);
      diff.added.push(entity);
    } else if (!same(old, entity)) diff.updated.push(entity);
  }
  for (const id of before.keys()) if (!seen.has(id)) diff.removed.push(id);
  return diff;
}

/** Room above a floor: enough for a block that stands two cells tall. */
const HEADROOM = 2;

/** The space a scene takes up: its tiles and what stands on them, or everything solid if there's no floor. */
export function sceneBounds(scene: Iterable<Entity>): Bounds {
  const boxes: [Vec3, Vec3][] = [];
  const entities = [...scene];
  for (const e of entities) {
    if (e.kind !== "tiles") continue;
    const [ox, oy, oz] = e.transform?.position ?? ZERO;
    for (const t of e.tiles) {
      const [x, , z] = cellToWorld(t);
      boxes.push([[ox + x - 0.5, oy, oz + z - 0.5], [ox + x + 0.5, oy + HEADROOM, oz + z + 0.5]]); // prettier-ignore
    }
  }
  if (!boxes.length)
    for (const e of entities) {
      if (e.kind === "mesh" || e.kind === "path") {
        const at = place(e);
        for (const p of e.kind === "mesh" ? e.vertices : e.points) boxes.push([toWorld(at, p), toWorld(at, p)]);
      }
      if (e.kind !== "solid") continue;
      const p = place(e);
      const h = halfExtents({ quaternion: p.quaternion, size: e.size });
      boxes.push([p.position.map((n, i) => n - h[i]) as unknown as Vec3, p.position.map((n, i) => n + h[i]) as unknown as Vec3]); // prettier-ignore
    }
  if (!boxes.length) return { min: [-1, 0, -1], max: [1, 1, 1] };
  const edge = (side: 0 | 1, best: (a: number, b: number) => number) =>
    [0, 1, 2].map((i) => boxes.reduce((n, b) => best(n, b[side][i]), boxes[0][side][i])) as unknown as Vec3;
  return { min: edge(0, Math.min), max: edge(1, Math.max) };
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** A plain description for people who can't see the picture. A game can usually say something better. */
export function describeScene(scene: Scene): string {
  const parts: string[] = [];
  const at = (p: Vec3 = ZERO) => `(${Math.round(p[0]) + 0}, ${Math.round(0 - p[2]) + 0})`;
  for (const e of scene) {
    if (e.visible === false) continue;
    if (e.kind === "tiles" && e.tiles.length) {
      const xs = e.tiles.map((t) => t.x);
      const ys = e.tiles.map((t) => t.y);
      const wide = Math.max(...xs) - Math.min(...xs) + 1;
      const tall = Math.max(...ys) - Math.min(...ys) + 1;
      const counts = new Map<string, number>();
      for (const t of e.tiles) {
        const name = e.kinds[t.kind]?.label;
        if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
      }
      const special = [...counts].map(([name, n]) => plural(n, `${name} tile`));
      const holes = wide * tall - e.tiles.length;
      if (holes) special.push(plural(holes, "hole"));
      parts.push(`A ${wide} by ${tall} board${special.length ? ` with ${special.join(", ")}` : ""}.`);
    }
    if (e.kind === "beacon") parts.push(`A glowing goal at ${at(e.transform?.position)}.`);
    if (e.kind === "mesh")
      parts.push(`A solid with ${e.vertices.length} corners and ${plural(e.faces.length, "face")}.`);
    if (e.kind === "label") parts.push(`Label: ${e.text}.`);
  }
  const solids = scene.filter((e) => e.kind === "solid" && e.visible !== false);
  if (solids.length)
    parts.push(`${plural(solids.length, "block")}, at ${solids.map((e) => at(e.transform?.position)).join(", ")}.`);
  return parts.join(" ");
}
