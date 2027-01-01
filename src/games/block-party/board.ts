/**
 * The board and a block, with no players, plans or drawing.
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

/** A move in a route: a roll north, east, south or west, or `-` to wait. A route is a string of them, such as "nne-s". */
export type Move = "n" | "e" | "s" | "w" | "-";
export const ROLLS = ["n", "e", "s", "w"] as const;
export const MOVES: readonly Move[] = [...ROLLS, "-"];
export const DIRECTION: Record<(typeof ROLLS)[number], Direction> = { n: "north", e: "east", s: "south", w: "west" };
export const movesIn = (route: string) => [...route] as Move[];

export const standing = ({ x, y }: Cell): Block => ({ x, y, orient: "stand" });

/** The change in x and y, and how the block ends up, for a roll from each position. */
const AFTER: Record<Orient, Record<(typeof ROLLS)[number], readonly [number, number, Orient]>> = {
  stand: { e: [1, 0, "lieX"], w: [-2, 0, "lieX"], n: [0, 1, "lieY"], s: [0, -2, "lieY"] },
  lieX: { e: [2, 0, "stand"], w: [-1, 0, "stand"], n: [0, 1, "lieX"], s: [0, -1, "lieX"] },
  lieY: { n: [0, 2, "stand"], s: [0, -1, "stand"], e: [1, 0, "lieY"], w: [-1, 0, "lieY"] },
};

export function roll(b: Block, move: Move): Block {
  if (move === "-") return b;
  const [dx, dy, orient] = AFTER[b.orient][move];
  return { x: b.x + dx, y: b.y + dy, orient };
}

/** The cells a block covers. */
export const footprint = ({ x, y, orient }: Block): Cell[] =>
  orient === "stand" ? [{ x, y }] : [{ x, y }, orient === "lieX" ? { x: x + 1, y } : { x, y: y + 1 }];

export const sameCell = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y;
export const overlaps = (a: Block, b: Block) => footprint(a).some((c) => footprint(b).some((d) => sameCell(c, d)));

/** What everyone can see of a puzzle. */
export interface Board {
  id: string;
  /** `.` is floor and `#` is a gap. The northmost row first, as it looks on the page. */
  rows: readonly string[];
  /** Each student's block, and the goal it has to stand on. */
  blocks: readonly { start: Cell; goal: Cell }[];
  /** Gray blocks, which repeat a loop of moves for as long as the run lasts. */
  loops: readonly { start: Cell; route: string }[];
}

export type Floor = Pick<Board, "rows">;
export const sizeOf = ({ rows }: Floor) => ({ width: rows[0].length, height: rows.length });
export const hasFloor = ({ rows }: Floor, { x, y }: Cell) => rows[rows.length - 1 - y]?.[x] === ".";
/** Would the whole block be over floor? */
export const fits = (floor: Floor, b: Block) => footprint(b).every((c) => hasFloor(floor, c));

/** Every cell with floor, west to east and then south to north. */
export function floorOf(floor: Floor): Cell[] {
  const { width, height } = sizeOf(floor);
  return Array.from({ length: width * height }, (_, i) => ({ x: i % width, y: Math.floor(i / width) })).filter((c) =>
    hasFloor(floor, c),
  );
}

export const isHome = (b: Block, goal: Cell) => b.orient === "stand" && sameCell(b, goal);

/** The 8 ways to turn and flip a board: `t` quarter turns counterclockwise, after a mirror if `t` is 4 or more. */
export const TRANSFORMS = 8;

export function transformBoard<B extends Board>(board: B, t: number): B {
  const { width, height } = sizeOf(board);
  const cell = ({ x, y }: Cell): Cell => {
    let c = { x: t >= 4 ? width - 1 - x : x, y };
    for (let i = 0; i < t % 4; i++) c = { x: (i % 2 ? width : height) - 1 - c.y, y: c.x };
    return c;
  };
  const [w, h] = t % 2 ? [height, width] : [width, height];
  const floor = new Set(floorOf(board).map((c) => `${cell(c).x},${cell(c).y}`));
  return {
    ...board,
    rows: Array.from({ length: h }, (_, i) =>
      Array.from({ length: w }, (_, x) => (floor.has(`${x},${h - 1 - i}`) ? "." : "#")).join(""),
    ),
    blocks: board.blocks.map((b) => ({ start: cell(b.start), goal: cell(b.goal) })),
    loops: board.loops.map((l) => ({ start: cell(l.start), route: transformRoute(l.route, t) })),
  };
}

export const transformRoute = (route: string, t: number): string =>
  movesIn(route)
    .map((m) => {
      if (m === "-") return m;
      const i = ROLLS.indexOf(m);
      return ROLLS[((t >= 4 ? (4 - i) % 4 : i) + 4 - (t % 4)) % 4];
    })
    .join("");
