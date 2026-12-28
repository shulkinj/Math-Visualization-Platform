import {
  axesOf,
  blendViews,
  type Bounds,
  type CameraSpec,
  DEFAULT_PITCH,
  fitView,
  followPoint,
  type View,
} from "./camera";
import { ease } from "./easing";
import { type Particle, particlesAt, shakeAt } from "./effects";
import { add, length, scale, sub, type Vec3 } from "./math";
import { Playback } from "./playback";
import { diffScene, type Entity, place, same, type Scene, sceneBounds, type SceneDiff } from "./scene";
import { calmed, CALM_SPEED, type Cue, type Override, overridesAt, type Timeline } from "./timeline";

/** One picture on a stage, as a game describes it. */
export interface ViewportSpec {
  id: string;
  scene: Scene;
  /** Plays from the start whenever this is a different object. Keep the same one to leave it playing. */
  timeline?: Timeline | null;
  camera?: CameraSpec;
  /** Not on screen. Keeps its place and its cues, but is drawn only about 5 times a second. */
  hidden?: boolean;
  /** On screen but not important, such as a small preview. Also drawn about 5 times a second. */
  minimized?: boolean;
}

/** A cue, and which viewport it came from. */
export interface TaggedCue extends Cue {
  viewportId: string;
}

const NONE: ReadonlyMap<string, Override> = new Map();
const EMPTY: CameraSpec = {};
/** The furthest shakes can push the view, in cells, however many happen at once. */
const MOST_SHAKE = 0.2;

/**
 * Everything about one viewport except drawing it: its scene, playback and camera. Pure, so any renderer can show it,
 * and it can be tested without one. Viewports share nothing, so they can't affect each other.
 */
export class ViewportRuntime {
  readonly id: string;
  readonly entities = new Map<string, Entity>();
  spec: ViewportSpec;
  playback: Playback | null = null;
  overrides: ReadonlyMap<string, Override> = NONE;
  private calm: boolean;
  private pending: SceneDiff | null = null;
  bounds: Bounds;
  private camera: CameraSpec;
  /** Where the camera was when it last got new orders, and how long ago. */
  private blend: { from: View; age: number; duration: number } | null = null;
  private followed: Vec3 | null = null;
  private orbit = { yaw: 0, pitch: 0 };
  private current: View | null = null;
  private aspect = 1;
  private announced = false;
  /** The playback time that `overrides` belong to. */
  private sampledAt = -1;
  /** Whether `overrides` need working out again even if the time is the same. */
  private stale = true;
  /** Whether the picture may have changed since the last `tick`. */
  private changed = true;

  constructor(spec: ViewportSpec, calm = false) {
    this.id = spec.id;
    this.spec = spec;
    this.calm = calm;
    this.camera = spec.camera ?? EMPTY;
    this.bounds = sceneBounds(spec.scene);
    this.setScene(spec.scene);
    this.setTimeline(spec.timeline);
  }

  update(spec: ViewportSpec): void {
    const old = this.spec;
    this.spec = spec;
    if (spec.scene !== old.scene) {
      this.setScene(spec.scene);
      const bounds = sceneBounds(spec.scene);
      // Ease to the new size of the board. A camera that jumped would be hard to watch.
      if (!same(bounds, this.bounds)) {
        this.startBlend(0.5);
        this.bounds = bounds;
      }
    }
    if ((spec.timeline ?? null) !== (old.timeline ?? null)) this.setTimeline(spec.timeline);
    const camera = spec.camera ?? EMPTY;
    if (!same(camera, this.camera)) {
      this.startBlend(camera.transition ?? 0.8);
      if (camera.follow?.entity !== this.camera.follow?.entity) this.followed = null;
      if (!camera.orbit) this.orbit = { yaw: 0, pitch: 0 };
      this.camera = camera;
    }
  }

  private setScene(scene: Scene): void {
    const diff = diffScene(this.entities, scene);
    if (!diff.added.length && !diff.updated.length && !diff.removed.length) return;
    for (const id of diff.removed) this.entities.delete(id);
    for (const e of [...diff.added, ...diff.updated]) this.entities.set(e.id, e);
    this.changed = this.stale = true;
    const p = this.pending;
    if (!p) {
      this.pending = diff;
      return;
    }
    // Two scenes since the last drawing: say only what the renderer needs to know now.
    const known = new Set(p.added.map((e) => e.id));
    const gone = new Set(diff.removed);
    const latest = (list: Entity[]) => list.filter((e) => !gone.has(e.id)).map((e) => this.entities.get(e.id)!);
    const updated = new Map<string, Entity>();
    for (const e of [...latest(p.updated), ...diff.updated]) if (!known.has(e.id)) updated.set(e.id, e);
    this.pending = {
      added: [...latest(p.added), ...diff.added],
      updated: [...updated.values()],
      // Removing something the renderer never saw does no harm.
      removed: [...new Set([...p.removed, ...diff.removed])],
    };
  }

  private setTimeline(tl: Timeline | null | undefined): void {
    this.playback = tl ? new Playback(this.calm ? calmed(tl) : tl) : null;
    this.overrides = NONE;
    this.stale = true;
    this.announced = false;
    this.changed = true;
  }

  private startBlend(duration: number): void {
    const seconds = duration * (this.calm ? CALM_SPEED : 1);
    this.blend = this.current && seconds > 0 ? { from: this.current, age: 0, duration: seconds } : null;
    this.changed = true;
  }

  /** Calm mode: short moves, no shakes, no particles. A move already playing carries on from the same moment. */
  setCalm(calm: boolean): void {
    if (calm === this.calm) return;
    this.calm = calm;
    const [old, tl] = [this.playback, this.spec.timeline];
    if (!old || !tl) return;
    const next = new Playback(calm ? calmed(tl) : tl, old.playing);
    const share = old.timeline.duration ? Math.min(1, old.time / old.timeline.duration) : 1;
    next.rate = old.rate;
    if (old.done) next.skipToEnd();
    else if (share > 0) next.time = share * next.timeline.duration;
    this.playback = next;
    this.stale = true;
    this.changed = true;
  }

  /** Turns the camera by hand, within what the spec allows. */
  orbitBy(yaw: number, pitch: number): void {
    const limit = this.camera.orbit;
    if (!limit) return;
    const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));
    const base = this.camera.pitch ?? DEFAULT_PITCH;
    this.orbit = {
      yaw: clamp(this.orbit.yaw + yaw, -limit.yaw, limit.yaw),
      pitch: clamp(
        this.orbit.pitch + pitch,
        Math.max(-limit.pitch, (limit.under ? -85 : 10) - base),
        Math.min(limit.pitch, 90 - base),
      ),
    };
    this.changed = true;
  }

  /** Ask for another drawing, for example after the panel changed size. */
  touch(): void {
    this.changed = true;
  }

  /** Moves time on. Says which cues fired, whether the timeline just ended, and whether there's anything new to draw. */
  tick(dt: number, aspect: number): { cues: TaggedCue[]; finished: boolean; changed: boolean } {
    let changed = this.changed || aspect !== this.aspect;
    this.changed = false;
    this.aspect = aspect;
    let cues: TaggedCue[] = [];
    let finished = false;
    const p = this.playback;
    if (p) {
      cues = p.advance(dt).map((c) => ({ ...c, viewportId: this.id }));
      if (!p.done) this.announced = false;
      else if (!this.announced) this.announced = finished = true;
    }
    const time = p?.time ?? -1;
    if (this.stale || time !== this.sampledAt) {
      this.overrides = this.attach(p ? overridesAt(p.timeline, p.time) : new Map());
      this.sampledAt = time;
      this.stale = false;
      changed = true;
    }
    if (this.moveCamera(dt)) changed = true;
    return { cues, finished, changed };
  }

  /** Puts everything that's attached where it belongs now. */
  private attach(overrides: Map<string, Override>): Map<string, Override> {
    for (const e of this.entities.values()) {
      const to = e.attachTo === undefined ? undefined : this.entities.get(e.attachTo);
      if (!to) continue;
      const [own, other] = [place(e, overrides.get(e.id)), place(to, overrides.get(to.id))];
      const at = { position: add(other.position, own.position), opacity: own.opacity * other.opacity };
      overrides.set(e.id, { ...overrides.get(e.id), ...at });
    }
    return overrides;
  }

  private goal(aspect: number, pitch?: number): View {
    const spec: CameraSpec = {
      ...this.camera,
      yaw: (this.camera.yaw ?? 0) + this.orbit.yaw,
      pitch: pitch ?? (this.camera.pitch ?? DEFAULT_PITCH) + this.orbit.pitch,
      ...(pitch !== undefined && { projection: "orthographic" }),
    };
    const view = fitView(spec, this.camera.fit ?? this.bounds, aspect);
    return this.followed ? { ...view, target: this.followed } : view;
  }

  private moveCamera(dt: number): boolean {
    let moved = false;
    const follow = this.camera.follow;
    const entity = follow && this.entities.get(follow.entity);
    if (follow && entity) {
      const to = place(entity, this.overrides.get(entity.id)).position;
      const rate = this.calm ? 0 : (follow.damping ?? 4);
      let next = this.followed ? followPoint(this.followed, to, rate, dt) : to;
      if (length(sub(to, next)) < 1e-3) next = to;
      moved = !same(next, this.followed);
      this.followed = next;
    } else if (this.followed) {
      this.followed = null;
      moved = true;
    }
    const goal = this.goal(this.aspect);
    if (this.blend) {
      this.blend.age += dt;
      const t = ease("smooth", this.blend.age / this.blend.duration);
      this.current = blendViews(this.blend.from, goal, t);
      if (this.blend.age >= this.blend.duration) this.blend = null;
      return true;
    }
    this.current = goal;
    return moved;
  }

  /** The camera right now, shakes included. */
  view(): View {
    const view = this.current ?? this.goal(this.aspect);
    const p = this.playback;
    if (!p || this.calm) return view;
    let [x, y] = [0, 0];
    for (const e of p.timeline.effects) {
      if (e.type !== "shake") continue;
      const [a, b] = shakeAt(e, p.time);
      [x, y] = [x + a, y + b];
    }
    if (!x && !y) return view;
    const k = Math.min(1, MOST_SHAKE / Math.hypot(x, y));
    [x, y] = [x * k, y * k];
    const { right, up } = axesOf(view);
    return { ...view, target: add(view.target, add(scale(right, x), scale(up, y))) };
  }

  /** Whether there's a floor to stand on. */
  hasFloor(): boolean {
    for (const e of this.entities.values()) if (e.kind === "tiles") return true;
    return false;
  }

  /** For the flat renderer: a floor seen from straight above. Anything else looks best from where the camera is. */
  flatView(): View {
    if (!this.hasFloor()) return this.view();
    const view = this.goal(this.aspect, 90);
    return this.current && this.blend ? { ...view, yaw: this.current.yaw } : view;
  }

  /** Particles alive right now, with the color of their burst. */
  particles(cap: number): { color: string; list: Particle[] }[] {
    const p = this.playback;
    if (!p || this.calm || cap <= 0) return [];
    const out: { color: string; list: Particle[] }[] = [];
    let left = cap;
    for (const e of p.timeline.effects) {
      if (e.type !== "burst" || left <= 0) continue;
      const list = particlesAt(e, p.time, left);
      if (list.length) out.push({ color: e.color, list });
      left -= list.length;
    }
    return out;
  }

  /** What changed since this was last asked. */
  takeDiff(): SceneDiff | null {
    const diff = this.pending;
    this.pending = null;
    return diff;
  }

  /** For a renderer that's starting from nothing. */
  resetDiff(): void {
    this.pending = { added: [...this.entities.values()], updated: [], removed: [] };
    this.changed = true;
  }
}

/** All the viewports of a stage. */
export class StageRuntime {
  readonly viewports = new Map<string, ViewportRuntime>();
  private calm = false;

  /** Adds, updates and removes viewports to match. Returns the ids that went away. */
  update(specs: readonly ViewportSpec[]): string[] {
    const ids = new Set(specs.map((s) => s.id));
    if (ids.size !== specs.length) throw new Error("Two viewports have the same id");
    const gone = [...this.viewports.keys()].filter((id) => !ids.has(id));
    for (const id of gone) this.viewports.delete(id);
    for (const spec of specs) {
      const old = this.viewports.get(spec.id);
      if (old) old.update(spec);
      else this.viewports.set(spec.id, new ViewportRuntime(spec, this.calm));
    }
    return gone;
  }

  setCalm(calm: boolean): void {
    this.calm = calm;
    for (const v of this.viewports.values()) v.setCalm(calm);
  }
}
