import * as THREE from "three";
import {
  axesOf,
  type BeaconEntity,
  distanceOf,
  isFlat,
  type PathEntity,
  positionOf,
  type Quality,
  type SolidEntity,
  type View,
  type ViewportRuntime,
} from "../../../core/engine3d";
import type { Backend, BackendOptions, DrawingStats, Frame } from "../backend";
import { GAP } from "../look";
import { Facets } from "./Facets";
import { Lights } from "./Lights";
import { Shared } from "./shared";
import { Solids } from "./Solids";
import { TileGrid } from "./TileGrid";

const basis = new THREE.Matrix4();
const v3 = () => new THREE.Vector3();
const [right, up, back] = [v3(), v3(), v3()];

/** One viewport's three.js scene. */
class Panel {
  readonly scene = new THREE.Scene();
  private readonly flat = new THREE.OrthographicCamera();
  private readonly deep = new THREE.PerspectiveCamera();
  private readonly sun = new THREE.DirectionalLight("#FFFFFF", 2.3);
  private readonly shared: Shared;
  private readonly grids = new Map<string, TileGrid>();
  private readonly facets = new Map<string, Facets>();
  private readonly solids: Solids;
  private readonly lights: Lights;

  constructor(shared: Shared) {
    this.shared = shared;
    this.solids = new Solids(shared, this.scene);
    this.lights = new Lights(shared, this.scene);
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target, new THREE.HemisphereLight("#C9D8FF", "#1A2350", 1.5));
    // The engine works out where everything goes, once, just before drawing.
    this.scene.matrixWorldAutoUpdate = true;
  }

  sync(runtime: ViewportRuntime): void {
    const diff = runtime.takeDiff();
    if (!diff) return;
    // Goes by what's there now, not by what the diff says went away: the 2D stand-in may have read earlier ones.
    for (const [kind, map] of [
      ["tiles", this.grids],
      ["mesh", this.facets],
    ] as const)
      // prettier-ignore
      for (const [id, part] of map)
        if (runtime.entities.get(id)?.kind !== kind) {
          part.release();
          map.delete(id);
        }
    for (const e of [...diff.added, ...diff.updated]) {
      if (e.kind === "mesh") {
        let part = this.facets.get(e.id);
        if (!part) this.facets.set(e.id, (part = new Facets(this.shared, this.scene)));
        part.set(e);
      }
      if (e.kind !== "tiles") continue;
      let grid = this.grids.get(e.id);
      if (!grid) this.grids.set(e.id, (grid = new TileGrid(this.shared, this.scene)));
      grid.set(e);
    }
  }

  update({ runtime, clock, particles }: Frame, camera: THREE.Camera, realShadows: boolean): void {
    this.sync(runtime);
    const solids: SolidEntity[] = [];
    const beacons: BeaconEntity[] = [];
    const paths: PathEntity[] = [];
    for (const e of runtime.entities.values()) {
      if (e.kind === "solid") solids.push(e);
      if (e.kind === "beacon") beacons.push(e);
      if (e.kind === "path") paths.push(e);
    }
    for (const grid of this.grids.values()) grid.draw(runtime.overrides, realShadows);
    for (const part of this.facets.values()) part.draw(runtime.overrides, realShadows);
    this.shared.clock.value = clock;
    const { forward } = axesOf(runtime.view());
    this.solids.draw(solids, runtime.overrides, realShadows, forward, this.grids.size > 0);
    this.lights.draw(beacons, paths, runtime.overrides, runtime.particles(particles), clock, camera);

    const { min, max } = runtime.bounds;
    const middle = this.sun.target.position.set((min[0] + max[0]) / 2, 0, (min[2] + max[2]) / 2);
    const reach = Math.hypot(max[0] - min[0], max[2] - min[2]) / 2 + 1.5;
    this.sun.position.copy(middle).add(back.set(-0.45, 1, 0.35).multiplyScalar(reach * 1.5));
    if (this.sun.castShadow !== realShadows) {
      this.sun.castShadow = realShadows;
      if (!realShadows) this.sun.shadow.dispose();
    }
    const box = this.sun.shadow.camera;
    if (realShadows && box.right !== reach) {
      [box.left, box.right, box.bottom, box.top, box.near, box.far] = [-reach, reach, -reach, reach, 0.1, reach * 4];
      box.updateProjectionMatrix();
    }
  }

  camera(view: View, aspect: number): THREE.Camera {
    const distance = distanceOf(view);
    const depth = 60 + 2 * view.halfHeight;
    const camera = isFlat(view) ? this.flat : this.deep;
    if (camera === this.flat) {
      this.flat.top = view.halfHeight;
      this.flat.bottom = -view.halfHeight;
      this.flat.right = view.halfHeight * aspect;
      this.flat.left = -this.flat.right;
    } else {
      this.deep.fov = view.fov;
      this.deep.aspect = aspect;
    }
    const lens = isFlat(view) ? this.flat : this.deep;
    lens.near = Math.max(0.1, distance - depth);
    lens.far = distance + depth;
    lens.updateProjectionMatrix();
    const axes = axesOf(view);
    basis.makeBasis(right.fromArray(axes.right), up.fromArray(axes.up), back.fromArray(axes.forward).negate());
    camera.quaternion.setFromRotationMatrix(basis);
    camera.position.fromArray(positionOf(view));
    return camera;
  }

  /** Compiles what this would need to be drawn with real shadows, without drawing it. */
  prepare(renderer: THREE.WebGLRenderer): Promise<unknown> {
    const before = this.sun.castShadow;
    this.sun.castShadow = true;
    const job = renderer.compileAsync(this.scene, this.deep);
    this.sun.castShadow = before;
    return job;
  }

  dispose(): void {
    for (const part of [...this.grids.values(), ...this.facets.values()]) part.release();
    this.solids.release();
    this.lights.release();
    this.sun.dispose();
  }
}

/** Draws every viewport on one canvas, with one WebGL context. */
export class WebGLBackend implements Backend {
  readonly kind = "webgl";
  readonly device: string;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly canvas = document.createElement("canvas");
  private shared = new Shared();
  private readonly panels = new Map<string, Panel>();
  private readonly listeners = new AbortController();
  private quality: Quality;
  /** Whether the shaders for real shadows are ready to use. Null until someone wants them. */
  private shadows: "making" | "ready" | null = null;
  private drawn = false;
  private lost = false;
  private readonly options: BackendOptions;
  private width = 1;
  private height = 1;

  constructor(host: HTMLElement, options: BackendOptions) {
    this.options = options;
    this.quality = options.quality;
    // Kept between frames, because a viewport with nothing new isn't drawn again.
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: options.quality.antialias,
      preserveDrawingBuffer: true,
      alpha: false,
      stencil: false,
    });
    this.renderer.info.autoReset = false;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    const gl = this.renderer.getContext();
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    this.device = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    const { signal } = this.listeners;
    this.canvas.addEventListener("webglcontextlost", () => this.check(), { signal });
    this.canvas.addEventListener(
      "webglcontextrestored",
      () => {
        this.lost = false;
        options.onRestored();
      },
      { signal },
    );
    this.canvas.setAttribute("role", "img");
    host.append(this.canvas);
  }

  /** Chrome can show a white page for a frame before it sends the event, so this doesn't wait for that. */
  check(): void {
    if (this.lost || !this.renderer.getContext().isContextLost()) return;
    this.lost = true;
    this.forget();
    this.options.onLost();
  }

  /** Lets go of everything on a graphics card that has stopped. Later it would be too late: it'd belong to nobody. */
  private forget(): void {
    for (const id of [...this.panels.keys()]) this.remove(id);
    this.shared.release(this.renderer);
    this.shared.dispose();
    this.shared = new Shared();
    this.shadows = null;
    this.drawn = false;
  }

  /**
   * Whether to draw real shadows now. Making their shaders can take half a second, so when a stage that's already
   * showing asks for them, that happens on the side and the soft ones stay until it's done.
   */
  private realShadows(): boolean {
    if (this.quality.shadows !== "real") return false;
    if (!this.drawn) this.shadows = "ready"; // the first picture has to wait for its shaders anyway
    if (this.shadows === null) {
      this.shadows = "making";
      const { shared } = this;
      const jobs = [...this.panels.values()].map((panel) => panel.prepare(this.renderer));
      void Promise.all(jobs).finally(() => {
        if (shared === this.shared && !this.listeners.signal.aborted) this.shadows = "ready";
      });
    }
    return this.shadows === "ready";
  }

  resize(width: number, height: number): void {
    [this.width, this.height] = [Math.max(1, width), Math.max(1, height)];
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.quality.dpr));
    this.renderer.setSize(this.width, this.height, false);
  }

  setQuality(quality: Quality): boolean {
    // Smooth edges are chosen when a WebGL context is made, and can't be changed later.
    if (quality.antialias !== this.quality.antialias) return false;
    this.quality = quality;
    this.resize(this.width, this.height);
    return true;
  }

  draw(frames: readonly Frame[], clear: boolean): void {
    const { renderer } = this;
    renderer.info.reset();
    if (clear) {
      renderer.setScissorTest(false);
      renderer.setClearColor(GAP);
      renderer.clear();
    }
    renderer.setScissorTest(true);
    const realShadows = this.realShadows();
    for (const frame of frames) {
      const { runtime, rect, background } = frame;
      let panel = this.panels.get(runtime.id);
      if (!panel) this.panels.set(runtime.id, (panel = new Panel(this.shared)));
      const camera = panel.camera(runtime.view(), rect.width / rect.height);
      panel.update(frame, camera, realShadows);
      const bottom = this.height - rect.y - rect.height;
      renderer.setViewport(rect.x, bottom, rect.width, rect.height);
      renderer.setScissor(rect.x, bottom, rect.width, rect.height);
      renderer.setClearColor(background);
      renderer.render(panel.scene, camera);
    }
    if (frames.length) this.drawn = true;
  }

  remove(viewportId: string): void {
    this.panels.get(viewportId)?.dispose();
    this.panels.delete(viewportId);
  }

  show(visible: boolean): void {
    this.canvas.hidden = !visible;
  }

  setLabel(label: string, describedBy: string): void {
    this.canvas.setAttribute("aria-label", label);
    this.canvas.setAttribute("aria-describedby", describedBy);
  }

  stats(): DrawingStats {
    const { render, memory, programs } = this.renderer.info;
    return {
      calls: render.calls,
      triangles: render.triangles,
      geometries: memory.geometries,
      textures: memory.textures,
      programs: programs?.length ?? 0,
    };
  }

  loseContext(milliseconds?: number): void {
    this.renderer.forceContextLoss();
    if (milliseconds !== undefined) setTimeout(() => this.renderer.forceContextRestore(), milliseconds);
  }

  dispose(): DrawingStats {
    this.listeners.abort();
    for (const id of [...this.panels.keys()]) this.remove(id);
    this.shared.release(this.renderer);
    this.shared.dispose();
    const left = this.stats();
    const lost = this.renderer.getContext().isContextLost();
    this.renderer.dispose();
    // Browsers allow only about 16 contexts, and are slow to clean up ones that are merely forgotten.
    if (!lost) this.renderer.forceContextLoss();
    this.canvas.remove();
    return left;
  }
}

export const create = (host: HTMLElement, options: BackendOptions): Backend => new WebGLBackend(host, options);
