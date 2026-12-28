/** The introduction's examples. Each one is run by the same code as the game, and the tests check what it says. */
import { emptyBoard, run, unpackZone, WILD, ZONE, type Board } from "../../core/life";
import { FIRST } from "./layout";
import type { Common } from "./views";

export interface Example {
  title: string;
  text: string[];
  frames: Board[];
  /** How long each generation shows. They play in a loop. */
  ms: number;
  /** Two generations to show side by side when less movement is asked for. */
  still: [number, number];
  /** Number the live cells, and the empty cells where one is about to be born. */
  counts: boolean;
  /** Put each color's shape on its cells. */
  shapes: boolean;
}

/** In these examples a cell's number is also its color: `A` and `B` and so on are different players. */
const COLORS = Array.from({ length: 8 }, (_, i) => i);

function board(...rows: string[]): Board {
  const b = emptyBoard(rows[0].length, rows.length);
  rows.forEach((row, y) => [...row].forEach((c, x) => (b.cells[y * b.w + x] = c === "." ? 0 : FIRST + "ABC".indexOf(c)))); // prettier-ignore
  return b;
}

const play = (start: Board, generations: number) => run(start, COLORS, generations);

const BLOCK = board("......", "......", "..AA..", "..AA..", "......", "......");
const BLINKER = board(".....", ".....", ".AAA.", ".....", ".....");
const GLIDER = board("..A.....", "A.A.....", ".AA.....", "........", "........", "........", "........", "........");
/** Two of one color and one of another on the left. Three different ones on the right. */
const FAMILY = board("..........", ".AA....BA.", ".B.....C..", "..........");

export const EXAMPLES: Example[] = [
  {
    title: "2 or 3 neighbors: a cell stays",
    text: [
      "Each cell counts the live cells among the 8 around it. Then the whole board changes at once.",
      "Every cell in this block has 3 live neighbors, so they all stay. It never changes.",
    ],
    frames: play(BLOCK, 1),
    ms: 1400,
    still: [0, 1],
    counts: true,
    shapes: false,
  },
  {
    title: "Exactly 3: a cell is born",
    text: [
      "An empty cell with exactly 3 live neighbors comes alive.",
      "A live cell with fewer than 2 neighbors is lonely, and with more than 3 it's crowded. Either way, it goes. That's why this line keeps flipping.",
    ],
    frames: play(BLINKER, 1),
    ms: 1400,
    still: [0, 1],
    counts: true,
    shapes: false,
  },
  {
    title: "Some patterns travel",
    text: [
      "Nobody tells this one to move. It's the same rules, over and over.",
      "It's called a glider. Every 4 generations it's one square farther along, on a diagonal. It could drift right into a neighbor's zone.",
    ],
    frames: play(GLIDER, 31),
    ms: 420,
    still: [0, 4],
    counts: false,
    shapes: false,
  },
  {
    title: "New cells take a color",
    text: [
      "On the left, two of the three parents are the same color, so the new cell is that color too.",
      "On the right, all three are different. The new cell is wild: it's alive, but it belongs to nobody.",
    ],
    frames: play(FAMILY, 1),
    ms: 1900,
    still: [0, 1],
    counts: false,
    shapes: true,
  },
];

/** Live neighbors of each cell. */
export function neighbors({ w, h, cells }: Board): number[] {
  return Array.from(cells, (_, i) => {
    let n = 0;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const [x, y] = [((i % w) + dx + w) % w, (Math.floor(i / w) + dy + h) % h];
        if ((dx || dy) && cells[y * w + x]) n++;
      }
    return n;
  });
}

/** The last step: what to do, with this game's own numbers and round 1's wild cells. */
export function yourTurn(view: Pick<Common, "cells" | "generations" | "wild">): Example {
  const zone = emptyBoard(ZONE, ZONE);
  const wild = unpackZone(view.wild)!;
  for (const i of wild) zone.cells[i] = WILD;
  return {
    title: "Now it's your turn",
    text: [
      `Plant up to ${view.cells} cells in your zone, in secret. Test them, then lock in.`,
      `Then everyone's zones run together for ${view.generations} generations. You score every cell that's your color at the end.`,
      ...(wild.length ? ["The hollow cells are wild. Every zone starts with the same ones."] : []),
    ],
    frames: [zone],
    ms: 1000,
    still: [0, 0],
    counts: false,
    shapes: false,
  };
}
