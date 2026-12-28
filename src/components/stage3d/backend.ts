import type { Quality, Rect, ViewportRuntime } from "../../core/engine3d";

/** One viewport to draw now. */
export interface Frame {
  runtime: ViewportRuntime;
  /** Where on the stage, in CSS pixels from the top left. */
  rect: Rect;
  background: string;
  /** Seconds, for things that shimmer on their own. Stays still in calm mode. */
  clock: number;
  /** The most particles to draw. */
  particles: number;
}

export interface DrawingStats {
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  programs: number;
}

/** Something that can draw viewports: WebGL, or the flat fallback. The engine decides when, and what. */
export interface Backend {
  readonly kind: "webgl" | "2d";
  /** What the computer calls its graphics, if it says. */
  readonly device: string;
  resize(width: number, height: number): void;
  /** False if this needs a whole new backend. */
  setQuality(quality: Quality): boolean;
  /** Draws only these viewports. The rest keep their last picture, unless `clear` wipes everything first. */
  draw(frames: readonly Frame[], clear: boolean): void;
  remove(viewportId: string): void;
  /** Called every frame, even when there's nothing to draw, to notice a graphics driver that has just stopped. */
  check?(): void;
  /** Hides the whole picture, or brings it back. */
  show(visible: boolean): void;
  setLabel(label: string, describedBy: string): void;
  stats(): DrawingStats;
  /** Pretends the graphics driver crashed, for testing. Comes back after `milliseconds`, if given. */
  loseContext(milliseconds?: number): void;
  /** Frees everything, and returns what's still held. That should be nothing. */
  dispose(): DrawingStats;
}

export interface BackendOptions {
  quality: Quality;
  onLost(): void;
  onRestored(): void;
}
export type CreateBackend = (host: HTMLElement, options: BackendOptions) => Backend;

export const NO_STATS: DrawingStats = { calls: 0, triangles: 0, geometries: 0, textures: 0, programs: 0 };
