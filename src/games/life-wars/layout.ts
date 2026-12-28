/** Where the zones go, and the shared board built from them. */
import { emptyBoard, unpackZone, WILD, ZONE, type Board, type Colors } from "../../core/life";

/** Zones start this far apart, which leaves a gap of 4 cells between them. */
export const PITCH = 12;
const MARGIN = (PITCH - ZONE) / 2;
/** A cell on the shared board is numbered by its place in the grid of zones, after dead and wild. */
export const FIRST = 2;

export interface Grid {
  cols: number;
  rows: number;
}

/** A little wider than tall, like a projector. */
const SHAPE = 1.6;

/** At least 2 by 2, so that a zone never wraps around straight into itself. */
export function gridFor(zones: number): Grid {
  let best: Grid & { cost: number } = { cols: 2, rows: 2, cost: Infinity };
  for (let rows = 2; rows <= 8; rows++) {
    const cols = Math.max(2, Math.ceil(zones / rows));
    const empty = cols * rows - zones;
    const cost = empty / zones + Math.abs(Math.log(cols / rows / SHAPE)) / 2;
    if (cost < best.cost) best = { cols, rows, cost };
  }
  return { cols: best.cols, rows: best.rows };
}

export const boardSize = ({ cols, rows }: Grid) => ({ w: cols * PITCH, h: rows * PITCH });

/** The top left cell of a place in the grid. */
export const cornerOf = ({ cols }: Grid, place: number) => ({
  x: (place % cols) * PITCH + MARGIN,
  y: Math.floor(place / cols) * PITCH + MARGIN,
});

/** Which place's zone a cell is in, or null in the gaps. */
export function placeAt({ cols }: Grid, x: number, y: number): number | null {
  const [dx, dy] = [(x % PITCH) - MARGIN, (y % PITCH) - MARGIN];
  if (dx < 0 || dy < 0 || dx >= ZONE || dy >= ZONE) return null;
  return Math.floor(y / PITCH) * cols + Math.floor(x / PITCH);
}

/** A place with nobody in it. */
export const EMPTY = -1;

/** What was planted: enough for any device to work out the whole run. */
export interface Planting extends Grid {
  /** The seat at each place, or EMPTY. */
  places: readonly number[];
  /** Each place's packed cells. */
  planted: string[];
  /** The packed wild cells, the same in every zone. */
  wild: string;
}

export function plant(p: Planting): Board {
  const { w, h } = boardSize(p);
  const board = emptyBoard(w, h);
  const wild = unpackZone(p.wild) ?? [];
  p.places.forEach((seat, place) => {
    if (seat === EMPTY) return;
    const { x, y } = cornerOf(p, place);
    const put = (i: number, v: number) => (board.cells[(y + Math.floor(i / ZONE)) * w + x + (i % ZONE)] = v);
    for (const i of wild) put(i, WILD);
    for (const i of unpackZone(p.planted[place]) ?? []) put(i, place + FIRST);
  });
  return board;
}

/** The color of each cell number: 0 for wild, and 1 or more for a group. */
export const colorsOf = (places: readonly number[], groupOf: (seat: number) => number): Colors => [
  -1,
  0,
  ...places.map((seat) => (seat === EMPTY ? -1 : groupOf(seat) + 1)),
];
