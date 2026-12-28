import type { Scene } from "three";
import { type MeshEntity, type Override, place, same } from "../../../core/engine3d";
import { SOLID } from "../look";
import { type Batch, CLEAR, type Shared } from "./shared";

/** A solid with flat faces, in a draw call of its own. */
export class Facets {
  private readonly shared: Shared;
  private readonly scene: Scene;
  private entity: MeshEntity | null = null;
  private batch: Batch | null = null;

  constructor(shared: Shared, scene: Scene) {
    this.shared = shared;
    this.scene = scene;
  }

  set(entity: MeshEntity): void {
    const old = this.entity;
    this.entity = entity;
    if (old && this.batch && same([old.vertices, old.faces], [entity.vertices, entity.faces])) return;
    this.release();
    this.batch = this.shared.single(entity);
    this.scene.add(this.batch.mesh);
  }

  draw(overrides: ReadonlyMap<string, Override>, realShadows: boolean): void {
    const { entity, batch } = this;
    if (!entity || !batch) return;
    const at = place(entity, overrides.get(entity.id));
    const look = { ...SOLID, ...entity.material };
    const clear = at.opacity < 1;
    batch.mesh.material = clear ? this.shared.mesh.clear : this.shared.mesh.solid;
    batch.mesh.renderOrder = clear ? CLEAR : 2;
    batch.mesh.castShadow = batch.mesh.receiveShadow = realShadows;
    batch.put(0, at.position, at.quaternion, at.scale);
    batch.dress(0, look.color, at.opacity, look.edge, look.edgeStrength, at.emissive);
    batch.commit(at.opacity > 0 ? 1 : 0);
  }

  release(): void {
    if (this.batch) this.shared.destroy(this.batch);
    this.batch = null;
  }
}
