import { L, type TileLevel } from "../../core/tiles";

const side = (x: number, c: number) => L.len({ x, "1": c });

/** Challenge levels, easiest first. Two of them can't be done. */
export const LEVELS: TileLevel[] = [
  {
    counts: { x: 2, "1": 4 },
    answer: { w: side(1, 2), h: side(0, 2) },
    note: "No big square yet. How tall can you make it?",
  },
  { counts: { x2: 1, x: 3, "1": 2 }, answer: { w: side(1, 2), h: side(1, 1) }, note: "Start with the big square." },
  { counts: { x2: 1, x: 5, "1": 6 }, answer: { w: side(1, 3), h: side(1, 2) }, note: "Where do the 1-tiles fit?" },
  { counts: { x2: 1, x: 4, "1": 4 }, answer: { w: side(1, 2), h: side(1, 2) }, note: "Can you make it a square?" },
  { counts: { x2: 1, x: 5, "1": 7 }, answer: null, note: "Something strange happens…" },
  {
    counts: { x2: 1, x: 4, "1": 3 },
    answer: { w: side(1, 3), h: side(1, 1) },
    note: "The same x-tiles as level 4, but fewer 1s.",
  },
  { counts: { x2: 2, x: 5, "1": 2 }, answer: { w: side(2, 1), h: side(1, 2) }, note: "Two big squares this time." },
  { counts: { x2: 1, x: 3, "1": 4 }, answer: null, note: "Something even stranger…" },
];
