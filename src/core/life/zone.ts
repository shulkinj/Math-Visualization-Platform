/** A home zone: 8 by 8 cells, numbered row by row from the top left. */
import { emptyBoard, finish, run, tally, WILD, type Board } from "./board";

export const ZONE = 8;
export const ZONE_CELLS = ZONE * ZONE;

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
/** Six cells a letter, so the last letter has two bits to spare. */
const PACKED = Math.ceil(ZONE_CELLS / 6);

/** Cells as a short string. The same cells always give the same string, whatever order they're in. */
export function packZone(cells: Iterable<number>): string {
  const bits = Array.from({ length: PACKED }, () => 0);
  for (const i of cells) bits[Math.floor(i / 6)] |= 1 << (i % 6);
  return bits.map((b) => LETTERS[b]).join("");
}

/** The cells in a packed zone, in order, or null if it isn't one. */
export function unpackZone(text: unknown): number[] | null {
  if (typeof text !== "string" || text.length !== PACKED) return null;
  const out: number[] = [];
  for (let k = 0; k < PACKED; k++) {
    const bits = LETTERS.indexOf(text[k]);
    if (bits < 0) return null;
    for (let b = 0; b < 6; b++) if (bits & (1 << b)) out.push(k * 6 + b);
  }
  return out.every((i) => i < ZONE_CELLS) ? out : null;
}

/** Cell number for someone's own cells in a zone run alone. */
export const MINE = 2;
const OWN_COLORS = [0, 1, 2];

/** One zone by itself, with so much room around it that nothing reaches an edge. */
function alone(mine: readonly number[], wild: readonly number[], generations: number): Board {
  // Nothing in Life spreads faster than one cell a generation.
  const room = generations + 1;
  const size = ZONE + 2 * room;
  const board = emptyBoard(size, size);
  const at = (i: number) => (room + Math.floor(i / ZONE)) * size + room + (i % ZONE);
  for (const i of wild) board.cells[at(i)] = WILD;
  for (const i of mine) board.cells[at(i)] = MINE;
  return board;
}

/** Every generation of a zone run alone. The zone is in the middle of a bigger board. */
export const runAlone = (mine: readonly number[], wild: readonly number[], generations: number): Board[] =>
  run(alone(mine, wild, generations), OWN_COLORS, generations);

/** How many of your own cells are left at the end of a zone run alone. */
export const countAlone = (mine: readonly number[], wild: readonly number[], generations: number): number =>
  tally(finish(alone(mine, wild, generations), OWN_COLORS, generations), MINE)[MINE];
