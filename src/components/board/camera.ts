import { useSyncExternalStore } from "react";
import { smooth } from "../../core/animation";

/** What a camera is looking at: the point in the middle, and how many pixels one square takes. */
export interface CameraView {
  x: number;
  y: number;
  unit: number;
}

export interface Box {
  x: [number, number];
  y: [number, number];
}

/** One square is never bigger than this, in pixels. */
const CLOSEST = 72;
/** Room past the last grid line. */
const MARGIN = 0.9;

/**
 * Pan and zoom over a square board that shows -half..half. It belongs to one device and never touches the game.
 * `follow` moves are for shows: they're ignored once someone has moved the camera themselves, until `release`.
 */
export class BoardCamera {
  width = 1;
  height = 1;
  /** Someone is steering, so shows leave the camera alone. */
  held = false;
  private view: CameraView = { x: 0, y: 0, unit: 20 };
  private home: Box | null = null;
  private listeners = new Set<() => void>();
  private frame = 0;
  readonly half: number;
  private still = false;
  /** Pixels at the top that something is covering. */
  private covered = 0;
  constructor(half: number, home: Box | null = null) {
    this.half = half;
    this.home = home;
  }

  get = () => this.view;
  subscribe = (fn: () => void) => (this.listeners.add(fn), () => void this.listeners.delete(fn));

  /** The unit at which the whole board just fits. */
  get least() {
    return Math.min(this.width, this.height) / (2 * (this.half + MARGIN));
  }
  /** On the board, for a pixel measured from the top left. */
  toBoard = (px: number, py: number): [number, number] => [
    this.view.x + (px - this.width / 2) / this.view.unit,
    this.view.y - (py - this.height / 2) / this.view.unit,
  ];
  toPixels = (x: number, y: number): [number, number] => [
    this.width / 2 + (x - this.view.x) * this.view.unit,
    this.height / 2 - (y - this.view.y) * this.view.unit,
  ];

  resize(width: number, height: number) {
    if (width === this.width && height === this.height) return;
    const first = this.width === 1;
    const whole = this.view.unit <= this.least * 1.01;
    this.width = width;
    this.height = height;
    if (first) this.view = this.clamp(this.home ? this.framing(this.home) : this.everything());
    else this.view = this.clamp(whole ? this.everything() : this.view);
    this.tell();
  }

  private everything = (): CameraView => ({ x: 0, y: 0, unit: this.least });
  private framing({ x, y }: Box): CameraView {
    const unit = Math.min(this.width / (x[1] - x[0]), (this.height - this.covered) / (y[1] - y[0]));
    return { x: (x[0] + x[1]) / 2, y: (y[0] + y[1]) / 2 + this.covered / 2 / unit, unit };
  }
  private clamp({ x, y, unit }: CameraView): CameraView {
    const u = Math.max(this.least, Math.min(Math.max(CLOSEST, this.least), unit));
    const room = (size: number) => Math.max(0, this.half + MARGIN - size / u / 2);
    const [rx, ry] = [room(this.width), room(this.height)];
    return { x: Math.max(-rx, Math.min(rx, x)), y: Math.max(-ry, Math.min(ry + this.covered / u, y)), unit: u };
  }
  private tell() {
    for (const fn of [...this.listeners]) fn();
  }
  private jump(view: CameraView) {
    this.view = this.clamp(view);
    this.tell();
  }
  private glide(to: CameraView, ms: number) {
    cancelAnimationFrame(this.frame);
    const goal = this.clamp(to);
    if (this.still || ms <= 0) return this.jump(goal);
    const from = this.view;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const e = smooth(t);
      // Zoom by equal ratios, so it feels steady.
      const unit = from.unit * (goal.unit / from.unit) ** e;
      this.jump({ x: from.x + (goal.x - from.x) * e, y: from.y + (goal.y - from.y) * e, unit });
      if (t < 1) this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }

  // ---------- Someone steering ----------

  private steer() {
    cancelAnimationFrame(this.frame);
    this.held = true;
    this.covered = 0;
  }
  panBy(dx: number, dy: number) {
    this.steer();
    const { x, y, unit } = this.view;
    this.jump({ x: x - dx / unit, y: y + dy / unit, unit });
  }
  /** Zoom while the point under (px, py) stays where it is. */
  zoomAt(factor: number, px = this.width / 2, py = this.height / 2) {
    this.steer();
    const [bx, by] = this.toBoard(px, py);
    const unit = this.clamp({ ...this.view, unit: this.view.unit * factor }).unit;
    this.jump({ x: bx - (px - this.width / 2) / unit, y: by + (py - this.height / 2) / unit, unit });
  }
  centerOn(x: number, y: number) {
    this.steer();
    this.jump({ ...this.view, x, y });
  }
  show(box: Box | null, ms = 500) {
    this.steer();
    this.glide(box ? this.framing(box) : this.everything(), ms);
  }

  // ---------- A show steering ----------

  /** Null is the whole board. `covered` pixels at the top have a caption over them, so frame the box below that. */
  follow(box: Box | null, ms = 700, covered = 0) {
    if (this.held) return;
    this.covered = Math.min(covered, this.height * 0.5);
    this.glide(box ? this.framing(box) : this.everything(), ms);
  }
  /** Jump instead of gliding. */
  calm(on: boolean) {
    this.still = on;
  }
  /** Let shows move the camera again. */
  release() {
    this.held = false;
    this.tell();
  }
  stop() {
    cancelAnimationFrame(this.frame);
  }
}

/** The camera's view, as something to render with. */
export const useCameraView = (camera: BoardCamera) => useSyncExternalStore(camera.subscribe, camera.get);

/** A box around some points, with room at the edges. */
export function boxAround(points: readonly (readonly [number, number])[], room = 2): Box {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return {
    x: [Math.min(...xs) - room, Math.max(...xs) + room],
    y: [Math.min(...ys) - room, Math.max(...ys) + room],
  };
}
