import { type Camera, Matrix4, type OrthographicCamera, Quaternion, type Scene, Vector3 } from "three";
import {
  add,
  type BeaconEntity,
  lies,
  mix,
  type Override,
  type Particle,
  type PathEntity,
  pathSegments,
  place,
  type Segment,
} from "../../../core/engine3d";
import { BEACON_COLOR } from "../look";
import { GrowingBatch, type Shared } from "./shared";

const basis = new Matrix4();
const [along, across, toward, turned] = [new Vector3(), new Vector3(), new Vector3(), new Quaternion()];
const FLOOR = new Vector3(0, 1, 0);

/** Beacons, paths and particles: everything that's made of light. A few draw calls, however many there are. */
export class Lights {
  private readonly rings: GrowingBatch;
  private readonly beams: GrowingBatch;
  private readonly halos: GrowingBatch;
  private readonly ribbons: GrowingBatch;

  constructor(shared: Shared, scene: Scene) {
    this.rings = new GrowingBatch(shared, scene, "ring");
    this.beams = new GrowingBatch(shared, scene, "beam");
    this.halos = new GrowingBatch(shared, scene, "halo");
    this.ribbons = new GrowingBatch(shared, scene, "ribbon");
  }

  draw(
    beacons: readonly BeaconEntity[],
    paths: readonly PathEntity[],
    overrides: ReadonlyMap<string, Override>,
    bursts: readonly { color: string; list: readonly Particle[] }[],
    clock: number,
    camera: Camera,
  ): void {
    this.trace(paths, overrides, camera);
    // Halos always face the camera.
    const face = camera.quaternion.toArray();
    const sparks = bursts.reduce((sum, b) => sum + b.list.length, 0);
    const rings = this.rings.room(beacons.length);
    const beams = this.beams.room(beacons.length);
    const halos = this.halos.room(beacons.length + sparks);
    beacons.forEach((beacon, i) => {
      const at = place(beacon, overrides.get(beacon.id));
      const { radius = 0.45, height = 2.4 } = beacon;
      const color = beacon.material?.color ?? BEACON_COLOR;
      const bright = at.emissive * at.opacity * (1 + 0.18 * Math.sin(clock * 2.4 + i));
      const [sx, sy, sz] = at.scale;
      const wide = radius / 0.72; // where the ring is in its picture
      rings!.put(i, add(at.position, [0, 0.02, 0]), at.quaternion, [2 * wide * sx, 1, 2 * wide * sz]);
      rings!.shine(i, color, 0.6 * bright);
      beams!.put(i, at.position, at.quaternion, [radius * 0.8 * sx, height * sy, radius * 0.8 * sz]);
      beams!.shine(i, color, 0.09 * bright);
      halos!.put(i, add(at.position, [0, 0.25, 0]), face, [radius * 4.5, radius * 4.5, 1]);
      halos!.shine(i, color, 0.1 * bright);
    });
    let n = beacons.length;
    for (const { color, list } of bursts)
      for (const { position, size, life } of list) {
        halos!.put(n, position, face, [size * 2.6, size * 2.6, 1]);
        halos!.shine(n, color, 1.6 * life);
        n++;
      }
    rings?.commit(beacons.length);
    beams?.commit(beacons.length);
    halos?.commit(n);
  }

  private trace(paths: readonly PathEntity[], overrides: ReadonlyMap<string, Override>, camera: Camera): void {
    const list: { from: Segment[0]; to: Segment[1]; path: PathEntity; bright: number }[] = [];
    for (const path of paths) {
      const at = place(path, overrides.get(path.id));
      const bright = at.emissive * at.opacity;
      if (bright > 0) for (const [from, to] of pathSegments(path, at)) list.push({ from, to, path, bright });
    }
    // A wide glow, and a thin white middle.
    const ribbons = this.ribbons.room(2 * list.length);
    if (!ribbons) return;
    const level = (camera as OrthographicCamera).isOrthographicCamera;
    camera.getWorldDirection(toward).negate();
    list.forEach(({ from, to, path, bright }, i) => {
      const middle = mix(from, to, 0.5);
      along.fromArray(to).sub(across.fromArray(from));
      const long = along.length() || 1e-6;
      along.divideScalar(long);
      const flat = lies(path);
      if (!flat && !level) toward.copy(camera.position).sub(across.fromArray(middle)).normalize();
      across.crossVectors(flat ? FLOOR : toward, along);
      // A beam aimed straight at the camera is only a dot.
      if (across.lengthSq() < 1e-8) across.set(1, 0, 0);
      across.normalize();
      basis.makeBasis(along, across, new Vector3().crossVectors(along, across));
      const turn = turned.setFromRotationMatrix(basis).toArray();
      const { width = 0.3, material } = path;
      ribbons.put(2 * i, middle, turn, [long, width, 1]);
      ribbons.shine(2 * i, material?.color ?? BEACON_COLOR, 0.95 * bright);
      ribbons.put(2 * i + 1, middle, turn, [long, width * 0.3, 1]);
      ribbons.shine(2 * i + 1, "#FFFFFF", 0.25 * bright);
    });
    ribbons.commit(2 * list.length);
  }

  release(): void {
    for (const b of [this.rings, this.beams, this.halos, this.ribbons]) b.release();
  }
}
