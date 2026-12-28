/** How fast the run plays. It follows the host's clock, so every screen shows the same generation. */
const HOLD_MS = 1000;
/** The first few are slow enough to follow. */
const SLOW = 5;
const SLOW_MS = 700;
const FAST_MS = 240;
const END_MS = 1500;

const startOf = (g: number) => HOLD_MS + Math.min(g - 1, SLOW) * SLOW_MS + Math.max(0, g - 1 - SLOW) * FAST_MS;

export const runMs = (generations: number) => startOf(generations + 1) + END_MS;

/** Which generation to show, this long after the run began. */
export function generationAt(ms: number, generations: number): number {
  let g = 0;
  while (g < generations && ms >= startOf(g + 1)) g++;
  return g;
}
