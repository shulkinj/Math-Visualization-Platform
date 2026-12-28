/**
 * The board and the block, with no players, turns or drawing.
 *
 * x grows east and y grows north. A block is 1×1×2, and `x, y` is the lowest cell it covers: the west end when it lies
 * east to west, and the south end when it lies south to north.
 */
import type { Cell, Direction } from "../../core/engine3d";

export type { Cell, Direction };
export type Orient = "stand" | "lieX" | "lieY";
export interface Block {
  x: number;
  y: number;
  orient: Orient;
}
export type Move = Direction | "wait";

/** In this order wherever a choice between them must be settled. */
export const DIRECTIONS: readonly Direction[] = ["north", "east", "south", "west"];
export const OPPOSITE: Record<Direction, Direction> = { north: "south", south: "north", east: "west", west: "east" };

export const standing = ({ x, y }: Cell): Block => ({ x, y, orient: "stand" });

/** The change in x and y, and how the block ends up, for a roll from each position. */
const ROLLS: Record<Orient, Record<Direction, readonly [number, number, Orient]>> = {
  stand: { east: [1, 0, "lieX"], west: [-2, 0, "lieX"], north: [0, 1, "lieY"], south: [0, -2, "lieY"] },
  lieX: { east: [2, 0, "stand"], west: [-1, 0, "stand"], north: [0, 1, "lieX"], south: [0, -1, "lieX"] },
  lieY: { north: [0, 2, "stand"], south: [0, -1, "stand"], east: [1, 0, "lieY"], west: [-1, 0, "lieY"] },
};

export function roll({ x, y, orient }: Block, direction: Direction): Block {
  const [dx, dy, next] = ROLLS[orient][direction];
  return { x: x + dx, y: y + dy, orient: next };
}

/** The cells a block covers. */
export const footprint = ({ x, y, orient }: Block): Cell[] =>
  orient === "stand"
    ? [{ x, y }]
    : orient === "lieX"
      ? [
          { x, y },
          { x: x + 1, y },
        ]
      : [
          { x, y },
          { x, y: y + 1 },
        ];

export const sameCell = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y;
export const overlaps = (a: Block, b: Block) => footprint(a).some((c) => footprint(b).some((d) => sameCell(c, d)));

/** `#` nothing there, `.` floor, `~` fragile: it holds a block lying down, but not one standing up. */
export type Tile = "#" | "." | "~";
export interface Slot {
  start: Cell;
  goal: Cell;
}
export interface BoardMap {
  id: string;
  /** The northmost row first, as it looks on the page. */
  rows: readonly string[];
  slots: readonly Slot[];
}

export const sizeOf = ({ rows }: Pick<BoardMap, "rows">) => ({ width: rows[0].length, height: rows.length });

export function tileAt({ rows }: Pick<BoardMap, "rows">, { x, y }: Cell): Tile {
  return (rows[rows.length - 1 - y]?.[x] ?? "#") as Tile;
}

/** Every cell with floor, west to east and then south to north. */
export function floorOf(map: Pick<BoardMap, "rows">): (Cell & { fragile: boolean })[] {
  const { width, height } = sizeOf(map);
  return Array.from({ length: width * height }, (_, i) => ({ x: i % width, y: Math.floor(i / width) }))
    .map((c) => ({ ...c, tile: tileAt(map, c) }))
    .filter((c) => c.tile !== "#")
    .map(({ x, y, tile }) => ({ x, y, fragile: tile === "~" }));
}

/** Would a block fall here? Over a gap, or standing on a fragile tile. */
export const falls = (map: Pick<BoardMap, "rows">, block: Block): boolean =>
  footprint(block).some((c) => {
    const tile = tileAt(map, c);
    return tile === "#" || (tile === "~" && block.orient === "stand");
  });

export const safeRolls = (map: Pick<BoardMap, "rows">, block: Block): Direction[] =>
  DIRECTIONS.filter((d) => !falls(map, roll(block, d)));

export const isDocked = (block: Block | null, goal: Cell): boolean =>
  block?.orient === "stand" && sameCell(block, goal);

/** Where some planned moves would take a block if nothing got in its way. They stop at a fall, or at its goal. */
export function follow(map: Pick<BoardMap, "rows">, from: Block, moves: readonly Move[], goal: Cell): PlannedStep[] {
  const steps: PlannedStep[] = [];
  let at = from;
  for (const move of moves) {
    if (move !== "wait") at = roll(at, move);
    const end = falls(map, at) ? "falls" : move !== "wait" && isDocked(at, goal) ? "docks" : null;
    steps.push({ move, at, end });
    if (end) break;
  }
  return steps;
}
export interface PlannedStep {
  move: Move;
  at: Block;
  end: "falls" | "docks" | null;
}

/** The 8 ways to turn and flip a square: `t` quarter turns counterclockwise, after a mirror if `t` is 4 or more. */
export const TRANSFORMS = 8;

export function transformCell({ x, y }: Cell, { width, height }: { width: number; height: number }, t: number): Cell {
  let c = { x: t >= 4 ? width - 1 - x : x, y };
  let [w, h] = [width, height];
  for (let i = 0; i < t % 4; i++) {
    c = { x: h - 1 - c.y, y: c.x };
    [w, h] = [h, w];
  }
  return c;
}

export function transformMap(map: BoardMap, t: number): BoardMap {
  const size = sizeOf(map);
  const [width, height] = t % 2 ? [size.height, size.width] : [size.width, size.height];
  const rows = Array.from({ length: height }, () => Array<string>(width).fill("#"));
  for (let y = 0; y < size.height; y++)
    for (let x = 0; x < size.width; x++) {
      const to = transformCell({ x, y }, size, t);
      rows[height - 1 - to.y][to.x] = tileAt(map, { x, y });
    }
  const move = (c: Cell) => transformCell(c, size, t);
  return {
    id: map.id,
    rows: rows.map((r) => r.join("")),
    slots: map.slots.map((s) => ({ start: move(s.start), goal: move(s.goal) })),
  };
}
