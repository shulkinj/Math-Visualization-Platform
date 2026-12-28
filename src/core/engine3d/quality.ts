/** What the drawing costs, as data. */
export interface Quality {
  /** The most device pixels to draw for each CSS pixel, each way. */
  dpr: number;
  shadows: "real" | "blob";
  /** The most particles alive at once, over the whole canvas. */
  particles: number;
  antialias: boolean;
}

export type Tier = "low" | "medium" | "high";

/** From the best to the cheapest. Each step gives up one thing: particles, then shadows, resolution and smooth edges. */
export const LADDER: readonly Quality[] = [
  { particles: 600, shadows: "real", dpr: 2, antialias: true },
  { particles: 160, shadows: "real", dpr: 2, antialias: true },
  { particles: 160, shadows: "blob", dpr: 2, antialias: true },
  { particles: 160, shadows: "blob", dpr: 1.5, antialias: true },
  { particles: 160, shadows: "blob", dpr: 1, antialias: true },
  { particles: 160, shadows: "blob", dpr: 1, antialias: false },
];

export const TIER_LEVEL: Record<Tier, number> = { high: 0, medium: 3, low: LADDER.length - 1 };
export const TIERS: Record<Tier, Quality> = {
  high: LADDER[TIER_LEVEL.high],
  medium: LADDER[TIER_LEVEL.medium],
  low: LADDER[TIER_LEVEL.low],
};

/** The steps that look different on this screen. One with 1 pixel per pixel gains nothing from a higher cap. */
export function ladderFor(devicePixelRatio: number): Quality[] {
  const seen = new Set<string>();
  return LADDER.filter((q) => {
    const id = JSON.stringify({ ...q, dpr: Math.min(q.dpr, devicePixelRatio) });
    return seen.has(id) ? false : seen.add(id);
  });
}

export interface GovernorOptions {
  /** How many frames to judge at a time. */
  window: number;
  /** Slower than this on average, in milliseconds, is too slow. */
  slow: number;
  /** Faster than this is good. The space between the two is where it leaves things alone. */
  fast: number;
  /** Frames to ignore after a change, while shaders compile. */
  settle: number;
  /** Good windows in a row before trying something better. Doubles each time that turns out to be too much. */
  patience: number;
  /** Slower than this at the cheapest level, for `hopeless` windows in a row, means 3D won't work here. */
  unusable: number;
  hopeless: number;
}

export const GOVERNOR: GovernorOptions = {
  window: 45,
  slow: 23,
  fast: 18.5,
  settle: 15,
  patience: 5,
  unusable: 80,
  hopeless: 3,
};

export type Advice = "down" | "up" | "fallback" | null;

/**
 * Watches frame times and says when to step down or up the ladder. It never flaps: slow and fast are far apart, it
 * needs several good windows to go up, and a level that failed is tried again only after a longer and longer wait.
 */
export class Governor {
  level: number;
  private readonly bottom: number;
  private readonly options: GovernorOptions;
  private frames: number[] = [];
  private skip: number;
  private good = 0;
  private awful = 0;
  private patience: number;
  private justWentUp = false;

  constructor(levels: number, start: number, options: Partial<GovernorOptions> = {}) {
    this.options = { ...GOVERNOR, ...options };
    this.bottom = levels - 1;
    this.level = Math.min(this.bottom, Math.max(0, start));
    this.skip = this.options.settle;
    this.patience = this.options.patience;
  }

  /** The average over the last whole window, leaving out the worst tenth so that one hiccup doesn't count. */
  private average(): number {
    const sorted = [...this.frames].sort((a, b) => a - b);
    const kept = sorted.slice(0, Math.max(1, Math.ceil(sorted.length * 0.9)));
    return kept.reduce((sum, x) => sum + x, 0) / kept.length;
  }

  private change(by: 1 | -1): Advice {
    this.level += by;
    this.skip = this.options.settle;
    this.good = 0;
    this.awful = 0;
    this.justWentUp = by < 0;
    return by > 0 ? "down" : "up";
  }

  /** Call after every frame drawn, with how long it took. `level` has already changed when this says so. */
  frame(milliseconds: number): Advice {
    if (this.skip > 0) {
      this.skip--;
      return null;
    }
    this.frames.push(milliseconds);
    if (this.frames.length < this.options.window) return null;
    const average = this.average();
    this.frames = [];

    if (average > this.options.slow) {
      this.good = 0;
      if (this.justWentUp) this.patience = Math.min(320, this.patience * 2);
      if (this.level < this.bottom) return this.change(1);
      this.awful = average > this.options.unusable ? this.awful + 1 : 0;
      return this.awful >= this.options.hopeless ? "fallback" : null;
    }
    this.awful = 0;
    if (average > this.options.fast) {
      this.good = 0;
      return null;
    }
    this.good++;
    if (this.good >= this.patience && this.level > 0) return this.change(-1);
    return null;
  }

  /** Forget the frames so far, for example after the tab was hidden. */
  reset(): void {
    this.frames = [];
    this.skip = this.options.settle;
  }
}
