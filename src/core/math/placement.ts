/** Seeded points that keep their distance (Poisson-disc style), on whole-number coordinates. */
import type { LatticePoint } from "./line";
import { shuffle } from "./random";

/** King-move distance: the bigger of the two differences. */
export const chebyshev = (a: LatticePoint, b: LatticePoint): number =>
  Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));

export interface PlacementOptions {
  count: number;
  /** Points stay within -half..half both ways. */
  half: number;
  /** The least Chebyshev distance between any two. */
  spacing: number;
  rng: () => number;
  /** Points already there, which the new ones must keep away from too. */
  taken?: readonly LatticePoint[];
}

const everyPoint = (half: number): LatticePoint[] =>
  Array.from({ length: (2 * half + 1) ** 2 }, (_, i): LatticePoint => [
    (i % (2 * half + 1)) - half,
    Math.floor(i / (2 * half + 1)) - half,
  ]);

/** Goes through the points in order and keeps each one that's far enough from those before it. */
function throwDarts(
  points: readonly LatticePoint[],
  { count, half, spacing, taken }: { count: number; half: number; spacing: number; taken: readonly LatticePoint[] },
): LatticePoint[] {
  const n = 2 * half + 1;
  // Marks everywhere too close to a point already placed, so checking one is a single look.
  const blocked = new Uint8Array(n * n);
  const block = ([x, y]: LatticePoint) => {
    for (let j = Math.max(-half, y - spacing + 1); j <= Math.min(half, y + spacing - 1); j++)
      for (let i = Math.max(-half, x - spacing + 1); i <= Math.min(half, x + spacing - 1); i++)
        blocked[(j + half) * n + i + half] = 1;
  };
  taken.forEach(block);
  const out: LatticePoint[] = [];
  for (const p of points) {
    if (out.length === count) break;
    if (blocked[(p[1] + half) * n + p[0] + half]) continue;
    out.push(p);
    block(p);
  }
  return out;
}

/**
 * `count` points at least `spacing` apart. It tries wider gaps first, so a few points still spread over the whole
 * square. Null if there's no room.
 */
export function placeSpaced({ count, half, spacing, rng, taken = [] }: PlacementOptions): LatticePoint[] | null {
  if (count <= 0) return [];
  const all = everyPoint(half);
  // Wider than this can't fit, so don't try.
  const widest = Math.max(spacing, Math.floor((2 * half + 1) / Math.sqrt(count + taken.length)));
  for (let gap = widest; gap >= spacing; gap--)
    for (let tries = 0; tries < (gap === spacing ? 30 : 3); tries++) {
      const out = throwDarts(shuffle(rng, all), { count, half, spacing: gap, taken });
      if (out.length === count) return out;
    }
  // A plain grid packs the most in.
  const from = Math.floor(rng() * Math.min(spacing, 1 + ((2 * half) % spacing)));
  const grid = all.filter(([x, y]) => (x + half - from) % spacing === 0 && (y + half - from) % spacing === 0);
  const out = throwDarts(shuffle(rng, grid), { count, half, spacing, taken });
  return out.length === count ? out : null;
}

export interface ClusterOptions extends Omit<PlacementOptions, "count"> {
  /** How many points each cluster has. */
  sizes: readonly number[];
  /** The furthest a member may be from its cluster's center. */
  radius: number;
}

export interface Cluster {
  center: LatticePoint;
  members: LatticePoint[];
}

/** A center for each cluster, spread out, then its members near it. Everyone keeps `spacing` from everyone. */
export function placeClusters({ sizes, half, spacing, radius, rng, taken = [] }: ClusterOptions): Cluster[] | null {
  const near = everyPoint(radius);
  // Keep centers off the edge where possible, so there's room all around them.
  for (let tries = 0; tries < 60; tries++) {
    const inset = Math.max(0, Math.min(spacing, half - spacing) - Math.floor(tries / 10));
    const centers = placeSpaced({ count: sizes.length, half: half - inset, spacing, rng });
    if (!centers) continue;
    const used = [...taken];
    const clusters = centers.map((center): Cluster => ({ center, members: [] }));
    // One each in turn, closest first, so no cluster takes the room another needs.
    for (let turn = 0; turn < Math.max(...sizes); turn++)
      clusters.forEach((c, i) => {
        if (turn >= sizes[i]) return;
        const spot = shuffle(rng, near)
          .sort((a, b) => Math.floor(chebyshev(a, [0, 0]) / 2) - Math.floor(chebyshev(b, [0, 0]) / 2))
          .map(([x, y]): LatticePoint => [c.center[0] + x, c.center[1] + y])
          .find((p) => chebyshev(p, [0, 0]) <= half && used.every((q) => chebyshev(p, q) >= spacing));
        if (!spot) return;
        used.push(spot);
        c.members.push(spot);
      });
    if (clusters.every((c, i) => c.members.length === sizes[i])) return clusters;
  }
  return null;
}
