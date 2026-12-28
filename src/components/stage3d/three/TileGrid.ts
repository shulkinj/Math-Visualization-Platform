import type { Scene } from "three";
import {
  add,
  cellToWorld,
  NO_TURN,
  ONE,
  type Override,
  type Placed,
  place,
  tileId,
  type TilesEntity,
} from "../../../core/engine3d";
import { TILE } from "../look";
import { GrowingBatch, type Shared } from "./shared";

/** A floor of slabs in one draw call. It's rewritten only when the floor changes, or for tiles a timeline is moving. */
export class TileGrid {
  private readonly slabs: GrowingBatch;
  private entity: TilesEntity | null = null;
  private index = new Map<string, number>();
  private moved = new Set<string>();
  private floor = "";
  private stale = true;

  constructor(shared: Shared, scene: Scene) {
    this.slabs = new GrowingBatch(shared, scene, "tiles");
  }

  set(entity: TilesEntity): void {
    this.entity = entity;
    this.index = new Map(entity.tiles.map((t, i) => [tileId(entity.id, t), i]));
    this.stale = true;
  }

  draw(overrides: ReadonlyMap<string, Override>, realShadows: boolean): void {
    const { entity } = this;
    if (!entity) return;
    const batch = this.slabs.room(entity.tiles.length);
    if (!batch) return;
    batch.mesh.receiveShadow = realShadows;
    const whole = place(entity, overrides.get(entity.id));
    const floor = JSON.stringify([whole.position, whole.opacity, whole.emissive]);
    if (floor !== this.floor) this.stale = true;
    const moving = new Set([...overrides.keys()].filter((id) => this.index.has(id)));
    if (!this.stale && !moving.size && !this.moved.size) return;
    const now = this.stale ? this.index.keys() : new Set([...moving, ...this.moved]);
    for (const id of now) this.write(this.index.get(id)!, whole, overrides.get(id));
    this.moved = moving;
    this.floor = floor;
    this.stale = false;
    batch.commit(entity.tiles.length);
  }

  private write(i: number, whole: Placed, over: Override | undefined): void {
    const batch = this.slabs.room(this.entity!.tiles.length)!;
    const tile = this.entity!.tiles[i];
    const kind = { ...TILE, ...this.entity!.kinds[tile.kind] };
    const top = add(over?.position ?? cellToWorld(tile, kind.top ?? 0), whole.position);
    const opacity = whole.opacity * (over?.opacity ?? kind.opacity ?? 1);
    const [sx, sy, sz] = over?.scale ?? ONE;
    const k = opacity > 0 ? 1 : 0; // Nothing at all, rather than an invisible box that hides what's behind it.
    const height = kind.height * sy;
    batch.put(i, [top[0], top[1] - height / 2, top[2]], over?.quaternion ?? NO_TURN, [kind.width * sx * k, height * k, kind.width * sz * k]); // prettier-ignore
    batch.dress(
      i,
      kind.color,
      opacity,
      kind.edge,
      kind.edgeStrength,
      over?.emissive ?? kind.emissive ?? whole.emissive,
    );
    batch.stamp(i, kind, true);
  }

  release(): void {
    this.slabs.release();
  }
}
