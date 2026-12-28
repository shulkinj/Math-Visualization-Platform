import {
  type Cell,
  focusLayout,
  Governor,
  ladderFor,
  layoutPanels,
  panelAt,
  pickCell,
  pickEntity,
  type Playback,
  project,
  type Quality,
  type Rect,
  StageRuntime,
  type TaggedCue,
  type Tier,
  TIERS,
  type View,
  type ViewportRuntime,
  type ViewportSpec,
  place,
} from "../../core/engine3d";
import { type Backend, type CreateBackend, type DrawingStats, type Frame, NO_STATS } from "./backend";
import { detectGraphics } from "./detect";
import { NAVY } from "./look";
import { Stage2DFallback } from "./Stage2DFallback";

export type Layout =
  "grid" | { focus: string } | ((count: number, width: number, height: number, gap: number) => Rect[]);
/** `auto` picks 3D when the computer can manage it. The others are for testing. */
export type RendererChoice = "auto" | "webgl" | "2d";

export interface EngineViewport extends ViewportSpec {
  background?: string;
}

export interface EngineOptions {
  viewports: readonly EngineViewport[];
  layout: Layout;
  gap: number;
  quality: Tier | "auto";
  renderer: RendererChoice;
  calm: boolean;
  label: string;
  describedBy: string;
  onPick?(viewportId: string, cell: Cell): void;
  onPickEntity?(viewportId: string, entityId: string): void;
  onPress?(viewportId: string): void;
  onCue?(viewportId: string, name: string, cue: TaggedCue): void;
  onFinish?(viewportId: string): void;
  onRenderer?(kind: "webgl" | "2d", why: string): void;
}

export interface StageStats extends DrawingStats {
  renderer: "webgl" | "2d" | "loading";
  /** Why it's drawing in 2D, or an empty string. */
  why: string;
  device: string;
  /** Frames the browser offered in the last second. */
  fps: number;
  /** How many times each viewport was drawn in the last second. One with nothing moving isn't drawn at all. */
  viewportFps: Record<string, number>;
  /** Average time our own code took per frame, in milliseconds, over the last second. */
  cpu: number;
  quality: Quality;
  /** Where "auto" is on its ladder: 0 is the best. */
  level: number;
}

/** Seconds between drawings of a viewport that's hidden or minimized. */
const LAZY = 0.2;
/** A longer pause than this, such as a sleeping laptop, isn't played through. */
const LONGEST = 0.1;
/** How long to wait for a lost WebGL context before going flat, in milliseconds. */
const PATIENCE = 4000;

let webgl: Promise<CreateBackend> | null = null;
/** The only way to three.js, so a page that shows no 3D never downloads it. */
const loadWebGL = () => (webgl ??= import("./three/WebGLBackend").then((m) => m.create));

let lastDisposed: DrawingStats | null = null;
/** What the last renderer to close still held on the graphics card. Should always be zero. */
export const lastDisposal = () => lastDisposed;

interface Slot {
  runtime: ViewportRuntime;
  spec: EngineViewport;
  rect: Rect | null;
  waited: number;
  drawn: number;
  fps: number;
}

/**
 * Runs a stage: one loop that moves every viewport on, draws the ones that changed, and puts the labels in place.
 * React only hands it new scenes. Nothing here causes a React render, except the callbacks.
 */
export class StageEngine {
  private readonly host: HTMLElement;
  private readonly canvasHost: HTMLElement;
  private readonly runtime = new StageRuntime();
  private readonly slots = new Map<string, Slot>();
  private readonly panels = new Map<string, HTMLElement>();
  private readonly labels = new Map<string, HTMLElement>();
  private readonly watcher: ResizeObserver;
  private readonly listeners = new AbortController();
  private options: EngineOptions;
  private backend: Backend | null = null;
  private why = "";
  /** Set once "auto" has given up on 3D for this stage. */
  private gaveUp = "";
  private building = 0;
  private governor: Governor;
  private readonly ladder: readonly Quality[];
  private quality: Quality;
  private width = 0;
  private height = 0;
  private frame = 0;
  private last = 0;
  private clock = 0;
  private repaint = true;
  /** Draws in place of WebGL while its context is lost. */
  private standIn: Backend | null = null;
  /** WebGL works again, and takes over at the next frame. */
  private back = false;
  private dpr = devicePixelRatio;
  private lostTimer = 0;
  private disposed = false;
  private second = { from: 0, frames: 0, cpu: 0, fps: 0, average: 0 };

  constructor(host: HTMLElement, canvasHost: HTMLElement, options: EngineOptions) {
    this.host = host;
    this.canvasHost = canvasHost;
    this.options = options;
    this.ladder = ladderFor(devicePixelRatio || 1);
    // Start in the middle: a fast computer moves up in a few seconds, and a slow one doesn't begin with a stutter.
    const middle = Math.max(
      0,
      this.ladder.findIndex((q) => q.shadows === "blob"),
    );
    this.governor = new Governor(this.ladder.length, middle);
    this.quality = this.wanted();
    this.watcher = new ResizeObserver(() => this.measure());
    this.watcher.observe(canvasHost);
    const { signal } = this.listeners;
    document.addEventListener("visibilitychange", () => this.wake(), { signal });
    this.listen(signal);
    this.measure();
    this.set(options);
    this.wake();
  }

  /** Whatever is drawing right now. */
  private get painter(): Backend | null {
    return this.standIn ?? this.backend;
  }

  private wanted(): Quality {
    const { quality } = this.options;
    return quality === "auto" ? this.ladder[this.governor.level] : TIERS[quality];
  }

  set(options: EngineOptions): void {
    const old = this.options;
    this.options = options;
    this.runtime.setCalm(options.calm);
    for (const id of this.runtime.update(options.viewports)) {
      this.backend?.remove(id);
      this.standIn?.remove(id);
      this.slots.delete(id);
      this.repaint = true;
    }
    for (const spec of options.viewports) {
      const slot = this.slots.get(spec.id);
      if (slot) {
        if (slot.spec.background !== spec.background) slot.runtime.touch();
        slot.spec = spec;
      } else {
        const runtime = this.runtime.viewports.get(spec.id)!;
        this.slots.set(spec.id, { runtime, spec, rect: null, waited: LAZY, drawn: 0, fps: 0 });
      }
    }
    this.arrange();
    this.painter?.setLabel(options.label, options.describedBy);
    if (options.renderer !== old.renderer) this.gaveUp = "";
    if (!this.building || options.renderer !== old.renderer) void this.build();
    else if (options.quality !== old.quality) this.applyQuality();
  }

  // ---- Choosing what to draw with ----

  private async build(): Promise<void> {
    const turn = ++this.building;
    const choice = this.options.renderer;
    let why = choice === "2d" ? "chosen" : this.gaveUp;
    const graphics = detectGraphics();
    if (!why) {
      if (!graphics.webgl) why = "WebGL isn't available";
      else if (graphics.software && choice === "auto") why = "no graphics card is available";
    }
    this.quality = this.wanted();
    if (!why)
      try {
        const create = await loadWebGL();
        if (turn !== this.building || this.disposed) return;
        this.install(
          create(this.canvasHost, {
            quality: this.quality,
            onLost: () => this.onLost(),
            onRestored: () => this.onRestored(),
          }),
          "",
        );
        return;
      } catch (error) {
        if (turn !== this.building || this.disposed) return;
        console.warn("3D didn't start, so this is drawn in 2D.", error);
        why = "3D didn't start";
      }
    this.install(new Stage2DFallback(this.canvasHost, !graphics.webgl || graphics.software), why);
  }

  private install(backend: Backend, why: string): void {
    this.retire();
    this.backend = backend;
    this.why = why;
    backend.setLabel(this.options.label, this.options.describedBy);
    for (const { runtime } of this.slots.values()) runtime.resetDiff();
    backend.resize(this.width, this.height);
    this.repaint = true;
    this.governor.reset();
    this.host.dataset.renderer = backend.kind;
    this.options.onRenderer?.(backend.kind, why);
    this.wake();
  }

  private retire(): void {
    clearTimeout(this.lostTimer);
    this.back = false;
    this.standIn?.dispose();
    this.standIn = null;
    if (this.backend) lastDisposed = this.backend.dispose();
    this.backend = null;
  }

  /** Draws flat at once, so the game goes on. The browser would show a white page with a sad face. */
  private onLost(): void {
    if (this.disposed || !this.backend) return;
    this.back = false;
    this.backend.show(false);
    this.standIn ??= new Stage2DFallback(this.canvasHost, false);
    this.standIn.setLabel(this.options.label, this.options.describedBy);
    this.repaint = true;
    clearTimeout(this.lostTimer);
    this.lostTimer = window.setTimeout(() => this.goFlat("the graphics driver stopped"), PATIENCE);
  }

  private onRestored(): void {
    clearTimeout(this.lostTimer);
    if (!this.disposed && this.standIn) this.back = true;
  }

  /** Ends the stand-in in the same frame that WebGL draws again, so an empty canvas never shows. */
  private takeBack(): void {
    this.back = false;
    this.standIn?.dispose();
    this.standIn = null;
    this.backend?.setLabel(this.options.label, this.options.describedBy);
    this.backend?.show(true);
    // The stand-in has read every change since, so WebGL needs to hear them all again.
    for (const { runtime } of this.slots.values()) runtime.resetDiff();
    this.repaint = true;
    this.governor.reset();
  }

  private goFlat(why: string): void {
    this.gaveUp = why;
    void this.build();
  }

  private applyQuality(): void {
    this.quality = this.wanted();
    if (!this.backend) return;
    if (this.backend.setQuality(this.quality)) this.repaint = true;
    else void this.build();
  }

  // ---- Where things go ----

  private measure(): void {
    const { clientWidth: width, clientHeight: height } = this.canvasHost;
    if (width === this.width && height === this.height) return;
    [this.width, this.height] = [width, height];
    this.backend?.resize(width, height);
    this.arrange();
    this.repaint = true;
    // Drawn at once, because changing a canvas's size wipes it and the next frame could be a flash of nothing.
    if (this.backend && this.last && !document.hidden) this.step(0);
  }

  private arrange(): void {
    const { layout, gap } = this.options;
    const shown = [...this.slots.values()].filter((s) => !s.spec.hidden);
    // In the order they were given, which can change.
    const order = new Map(this.options.viewports.map((v, i) => [v.id, i]));
    shown.sort((a, b) => order.get(a.spec.id)! - order.get(b.spec.id)!);
    const focus = typeof layout === "object" ? shown.findIndex((s) => s.spec.id === layout.focus) : -1;
    const [n, w, h] = [shown.length, this.width, this.height];
    const rects =
      typeof layout === "function"
        ? layout(n, w, h, gap)
        : focus >= 0
          ? focusLayout(n, focus, w, h, gap)
          : layoutPanels(n, w, h, gap);
    for (const slot of this.slots.values()) {
      const rect = rects[shown.indexOf(slot)] ?? null;
      if (JSON.stringify(rect) !== JSON.stringify(slot.rect)) {
        slot.rect = rect;
        this.repaint = true;
      }
      this.placePanel(slot);
    }
  }

  private placePanel({ rect, spec }: Slot): void {
    const el = this.panels.get(spec.id);
    if (!el) return;
    el.hidden = !rect;
    if (rect)
      Object.assign(el.style, { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.width}px`, height: `${rect.height}px` }); // prettier-ignore
  }

  /** The HTML that lies over a viewport, or null when it goes away. */
  setPanel(viewportId: string, el: HTMLElement | null): void {
    if (el) this.panels.set(viewportId, el);
    else this.panels.delete(viewportId);
    const slot = this.slots.get(viewportId);
    if (slot) this.placePanel(slot);
  }

  setLabelElement(viewportId: string, labelId: string, el: HTMLElement | null): void {
    const id = `${viewportId}\n${labelId}`;
    if (el) this.labels.set(id, el);
    else this.labels.delete(id);
    this.slots.get(viewportId)?.runtime.touch();
  }

  private placeLabels({ runtime, rect }: Slot): void {
    if (!rect) return;
    const flat = this.painter?.kind === "2d";
    const view = flat ? runtime.flatView() : runtime.view();
    // From straight above, height doesn't show, so a label would cover what it's floating over.
    const lift = flat && runtime.hasFloor() ? (0.3 * rect.height) / 2 / view.halfHeight : 0;
    for (const e of runtime.entities.values()) {
      if (e.kind !== "label") continue;
      const el = this.labels.get(`${runtime.id}\n${e.id}`);
      if (!el) continue;
      const at = place(e, runtime.overrides.get(e.id));
      const p = at.opacity > 0 ? project(view, rect.width / rect.height, at.position) : null;
      el.style.visibility = p ? "visible" : "hidden";
      if (!p) continue;
      const [x, y] = [((p[0] + 1) / 2) * rect.width, ((1 - p[1]) / 2) * rect.height - lift * at.position[1]];
      el.style.opacity = String(at.opacity);
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${at.scale[0]})`;
    }
  }

  // ---- The loop ----

  private wake(): void {
    cancelAnimationFrame(this.frame);
    this.last = 0;
    this.governor.reset();
    if (!this.disposed && !document.hidden) this.frame = requestAnimationFrame(this.loop);
  }

  private readonly loop = (now: number): void => {
    this.frame = requestAnimationFrame(this.loop);
    const gap = this.last ? now - this.last : 0;
    this.last = now;
    const before = performance.now();
    const drew = this.step(Math.min(LONGEST, gap / 1000));
    this.count(now, performance.now() - before);
    if (drew && gap && this.painter?.kind === "webgl" && this.options.quality === "auto") this.judge(gap);
  };

  private judge(milliseconds: number): void {
    const advice = this.governor.frame(milliseconds);
    if (advice === "fallback") {
      if (this.options.renderer === "auto") this.goFlat("3D was too slow");
    } else if (advice) this.applyQuality();
  }

  private count(now: number, cpu: number): void {
    const s = this.second;
    s.frames++;
    s.cpu += cpu;
    if (!s.from) s.from = now;
    const passed = now - s.from;
    if (passed < 1000) return;
    // Dragged to a screen with a different resolution.
    if (devicePixelRatio !== this.dpr) {
      this.dpr = devicePixelRatio;
      this.backend?.resize(this.width, this.height);
      this.repaint = true;
    }
    const rate = (n: number) => Math.round((n * 1000) / passed);
    for (const slot of this.slots.values()) [slot.fps, slot.drawn] = [rate(slot.drawn), 0];
    this.second = { from: now, frames: 0, cpu: 0, fps: rate(s.frames), average: s.cpu / s.frames };
  }

  /** Moves everything on by `dt` seconds. Returns whether anything was drawn. */
  private step(dt: number): boolean {
    const { calm } = this.options;
    if (!calm) this.clock += dt;
    if (this.back) this.takeBack();
    this.backend?.check?.();
    const painter = this.painter;
    const ready = painter !== null && this.width > 0 && this.height > 0;
    const cues: TaggedCue[] = [];
    const finished: string[] = [];
    const due: Slot[] = [];
    // Only until something can be drawn: a stage that's still loading shouldn't play to nobody.
    if (!ready) return false;

    for (const slot of this.slots.values()) {
      const { spec, runtime, rect } = slot;
      slot.waited += dt;
      if ((spec.hidden || spec.minimized) && slot.waited < LAZY && !this.repaint) continue;
      const aspect = rect ? rect.width / Math.max(1, rect.height) : 1;
      const result = runtime.tick(slot.waited, aspect);
      slot.waited = 0;
      cues.push(...result.cues);
      if (result.finished) finished.push(spec.id);
      const shimmers = !calm && painter.kind === "webgl" && this.shimmers(runtime);
      if (rect && rect.width > 0 && rect.height > 0 && (this.repaint || result.changed || shimmers)) due.push(slot);
    }

    if (due.length || this.repaint) {
      const particles = Math.floor(this.quality.particles / Math.max(1, this.slots.size));
      const frames: Frame[] = due.map(({ runtime, rect, spec }) => {
        return { runtime, rect: rect!, background: spec.background ?? NAVY, clock: this.clock, particles };
      });
      const { repaint } = this;
      this.repaint = false;
      try {
        painter.draw(frames, repaint);
      } catch (error) {
        // Better a flat picture than none.
        if (painter.kind === "2d") throw error;
        console.warn("3D stopped working, so this is drawn in 2D.", error);
        this.goFlat("3D stopped working");
      }
      for (const slot of due) {
        slot.drawn++;
        this.placeLabels(slot);
      }
    }
    // Last, because a callback may well hand over a new scene.
    for (const c of cues) this.options.onCue?.(c.viewportId, c.name, c);
    for (const id of finished) this.options.onFinish?.(id);
    return due.length > 0;
  }

  private shimmers(runtime: ViewportRuntime): boolean {
    for (const e of runtime.entities.values()) {
      if (e.visible === false) continue;
      if (e.kind === "beacon") return true;
      if (e.kind === "tiles" && Object.values(e.kinds).some((k) => k.flow)) return true;
    }
    return false;
  }

  // ---- Pointer ----

  private listen(signal: AbortSignal): void {
    let down: { id: number; x: number; y: number; slot: Slot; dragging: boolean } | null = null;
    const { host } = this;
    const at = (e: PointerEvent) => {
      const box = this.canvasHost.getBoundingClientRect();
      return [e.clientX - box.left, e.clientY - box.top] as const;
    };
    host.addEventListener(
      "pointerdown",
      (e) => {
        if (e.button !== 0 || (e.target as Element).closest("button, a, input, select, textarea, label")) return;
        const [x, y] = at(e);
        const slots = [...this.slots.values()].filter((s) => s.rect);
        const slot = slots[panelAt(slots.map((s) => s.rect!), x, y)]; // prettier-ignore
        down = slot ? { id: e.pointerId, x, y, slot, dragging: false } : null;
      },
      { signal },
    );
    host.addEventListener(
      "pointermove",
      (e) => {
        if (down?.id !== e.pointerId) return;
        const [x, y] = at(e);
        if (!down.dragging) {
          if (Math.hypot(x - down.x, y - down.y) < 6) return;
          down.dragging = true;
          if (down.slot.spec.camera?.orbit) host.setPointerCapture(e.pointerId);
        }
        // Only the rest of the drag turns the camera, so it doesn't jump as the drag begins.
        else down.slot.runtime.orbitBy((down.x - x) * 0.35, (y - down.y) * 0.35);
        [down.x, down.y] = [x, y];
      },
      { signal },
    );
    host.addEventListener(
      "pointerup",
      (e) => {
        if (down?.id !== e.pointerId) return;
        const { slot, dragging, x, y } = down;
        down = null;
        if (dragging || !slot.rect) return;
        const { runtime, spec, rect } = slot;
        const view = this.painter?.kind === "2d" ? runtime.flatView() : runtime.view();
        const cell = pickCell(view, rect, x, y);
        const { onPickEntity } = this.options;
        const entity = onPickEntity ? pickEntity(view, rect, x, y, runtime.entities.values(), runtime.overrides) : null;
        this.options.onPress?.(spec.id);
        if (entity !== null) onPickEntity!(spec.id, entity);
        else if (cell) this.options.onPick?.(spec.id, cell);
      },
      { signal },
    );
    host.addEventListener("pointercancel", () => (down = null), { signal });
  }

  // ---- For the page ----

  playback(viewportId: string): Playback | null {
    return this.runtime.viewports.get(viewportId)?.playback ?? null;
  }

  view(viewportId: string): View | null {
    return this.runtime.viewports.get(viewportId)?.view() ?? null;
  }

  stats(): StageStats {
    return {
      ...(this.painter?.stats() ?? NO_STATS),
      renderer: this.painter?.kind ?? "loading",
      why: this.standIn ? "waiting for the graphics driver" : this.why,
      device: this.painter?.device ?? "",
      fps: this.second.fps,
      cpu: this.second.average,
      viewportFps: Object.fromEntries([...this.slots].map(([id, s]) => [id, s.fps])),
      quality: this.quality,
      level: this.governor.level,
    };
  }

  loseContext(milliseconds?: number): void {
    this.backend?.loseContext(milliseconds);
  }

  dispose(): void {
    this.disposed = true;
    this.building++;
    cancelAnimationFrame(this.frame);
    this.listeners.abort();
    this.watcher.disconnect();
    this.retire();
  }
}
