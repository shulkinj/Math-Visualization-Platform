/** A cell is 0 when dead, WILD when alive but nobody's, and 2 or more for somebody's. */
export const DEAD = 0;
export const WILD = 1;

export interface Board {
  w: number;
  h: number;
  /** Row by row from the top left. */
  cells: Uint8Array;
}

/** The color of each cell number. Several owners, such as teammates, may share one. WILD has a color of its own. */
export type Colors = ArrayLike<number>;

export const emptyBoard = (w: number, h: number): Board => ({ w, h, cells: new Uint8Array(w * h) });

/** Mixes a place and a time into a number that favors no direction. */
function scramble(x: number, y: number, generation: number): number {
  let n = Math.imul(x + 1, 0x9e3779b1) ^ Math.imul(y + 1, 0x85ebca6b) ^ Math.imul(generation + 1, 0xc2b2ae35);
  n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d);
  n = Math.imul(n ^ (n >>> 12), 0x297a2d39);
  return (n ^ (n >>> 15)) >>> 0;
}

/**
 * Who a newborn belongs to, from its three parents. It takes the color that at least two of them share, or is WILD if
 * all three differ. If parents of that color have different owners, the one with two of the three is credited. With one
 * each, `chance` picks between them. That never changes the color.
 */
export function childOf(a: number, b: number, c: number, colors: Colors, chance: number): number {
  const [p, q, r] = [colors[a], colors[b], colors[c]];
  const color = p === q || p === r ? p : q === r ? q : null;
  if (color === null) return WILD;
  const same = [a, b, c].filter((v) => colors[v] === color);
  // In order of number, so that where a parent stands doesn't matter.
  same.sort((x, y) => x - y);
  if (same.length === 3 && (same[0] === same[1] || same[1] === same[2])) return same[1];
  return same[chance % same.length];
}

/** The next generation. The board's edges wrap around: off the right is back on the left. */
export function step({ w, h, cells }: Board, colors: Colors, generation = 0): Board {
  const count = new Uint8Array(w * h);
  const parents = new Uint8Array(w * h * 3);
  // The box around everything alive. Nothing changes more than one cell outside it.
  let [left, right, top, bottom] = [w, -1, h, -1];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = cells[y * w + x];
      if (v === DEAD) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      bottom = y;
      for (let dy = -1; dy <= 1; dy++) {
        const row = ((y + dy + h) % h) * w;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const i = row + ((x + dx + w) % w);
          if (count[i] < 3) parents[i * 3 + count[i]] = v;
          count[i]++;
        }
      }
    }
  const next = new Uint8Array(w * h);
  if (right < 0) return { w, h, cells: next };
  // At an edge, "one outside" wraps around to the far side, so look everywhere.
  if (left === 0 || right === w - 1) [left, right] = [1, w - 2];
  if (top === 0 || bottom === h - 1) [top, bottom] = [1, h - 2];
  for (let y = top - 1; y <= bottom + 1; y++)
    for (let x = left - 1; x <= right + 1; x++) {
      const i = y * w + x;
      if (cells[i] !== DEAD) {
        if (count[i] === 2 || count[i] === 3) next[i] = cells[i];
      } else if (count[i] === 3) {
        const chance = scramble(x, y, generation);
        next[i] = childOf(parents[i * 3], parents[i * 3 + 1], parents[i * 3 + 2], colors, chance);
      }
    }
  return { w, h, cells: next };
}

/** Every generation, starting with the board itself. */
export function run(start: Board, colors: Colors, generations: number): Board[] {
  const out = [start];
  for (let g = 0; g < generations; g++) out.push(step(out[g], colors, g));
  return out;
}

/** Only the last generation. */
export function finish(start: Board, colors: Colors, generations: number): Board {
  let board = start;
  for (let g = 0; g < generations; g++) board = step(board, colors, g);
  return board;
}

/** How many cells there are of each number, up to `most`. */
export function tally({ cells }: Board, most: number): number[] {
  const out = Array.from({ length: most + 1 }, () => 0);
  for (const v of cells) out[v]++;
  return out;
}
