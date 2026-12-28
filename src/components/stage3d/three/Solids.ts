import type { Scene } from "three";
import {
  halfExtents,
  NO_TURN,
  type Override,
  type Placed,
  place,
  type Shape,
  type SolidEntity,
  type Vec3,
} from "../../../core/engine3d";
import { SOLID } from "../look";
import { CLEAR, GrowingBatch, type Shared } from "./shared";

type Item = { solid: SolidEntity; at: Placed; far: number };

/** Every solid in a scene: one draw call for each shape in use, and one for the soft shadows under them. */
export class Solids {
  private readonly shared: Shared;
  private readonly scene: Scene;
  private readonly batches = new Map<string, GrowingBatch>();
  private readonly blobs: GrowingBatch;

  constructor(shared: Shared, scene: Scene) {
    this.shared = shared;
    this.scene = scene;
    this.blobs = new GrowingBatch(shared, scene, "blob");
  }

  /** `forward` is the way the camera looks. Soft shadows need a `floor` to fall on. */
  draw(
    solids: readonly SolidEntity[],
    overrides: ReadonlyMap<string, Override>,
    realShadows: boolean,
    forward: Vec3,
    floor: boolean,
  ): void {
    const groups = new Map<string, Item[]>();
    const shadows: Item[] = [];
    for (const solid of solids) {
      const at = place(solid, overrides.get(solid.id));
      if (at.opacity <= 0) continue;
      const [x, y, z] = at.position;
      const item = { solid, at, far: x * forward[0] + y * forward[1] + z * forward[2] };
      const id = `${solid.shape ?? "box"}${at.opacity < 1 ? " clear" : ""}`;
      const group = groups.get(id);
      if (group) group.push(item);
      else groups.set(id, [item]);
      if (floor && !realShadows) shadows.push(item);
    }
    for (const id of groups.keys()) {
      if (this.batches.has(id)) continue;
      const [shape, clear] = id.split(" ");
      this.batches.set(id, new GrowingBatch(this.shared, this.scene, shape as Shape, clear ? CLEAR : undefined));
    }
    for (const [id, batch] of this.batches) {
      const items = groups.get(id) ?? [];
      const list = batch.room(items.length);
      if (!list) continue;
      // What's behind goes first, so it shows through what's in front.
      if (id.endsWith("clear")) items.sort((a, b) => b.far - a.far);
      list.mesh.castShadow = list.mesh.receiveShadow = realShadows;
      items.forEach(({ solid, at }, i) => {
        const look = { ...SOLID, ...solid.material };
        list.put(i, at.position, at.quaternion, sized(solid, at));
        list.dress(i, look.color, at.opacity, look.edge, look.edgeStrength, at.emissive);
        if (list.kind === "box") list.stamp(i, look, false);
      });
      list.commit(items.length);
    }
    this.soften(shadows);
  }

  private soften(items: readonly Item[]): void {
    const blobs = this.blobs.room(items.length);
    if (!blobs) return;
    let n = 0;
    for (const { solid, at } of items) {
      const h = halfExtents({ quaternion: at.quaternion, size: sized(solid, at) });
      const above = at.position[1] - h[1];
      if (above < -0.05 || above > 4) continue;
      const spread = 1.3 + above * 0.15;
      blobs.put(n, [at.position[0], 0.012, at.position[2]], NO_TURN, [2 * h[0] * spread, 1, 2 * h[2] * spread]);
      blobs.shine(n, "#FFFFFF", 0.62 * at.opacity * (1 - Math.max(0, above) / 4));
      n++;
    }
    blobs.commit(n);
  }

  release(): void {
    for (const b of this.batches.values()) b.release();
    this.blobs.release();
  }
}

const sized = ({ size }: SolidEntity, { scale }: Placed): Vec3 => [
  size[0] * scale[0],
  size[1] * scale[1],
  size[2] * scale[2],
];
