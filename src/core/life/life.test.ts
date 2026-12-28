import { describe, expect, it } from "vitest";
import { mulberry32 } from "../math";
import {
  childOf,
  countAlone,
  emptyBoard,
  finish,
  MINE,
  packZone,
  run,
  runAlone,
  step,
  tally,
  unpackZone,
  WILD,
  ZONE_CELLS,
  type Board,
} from "./index";

const COLORS = [0, 1, 2, 3, 4, 2]; // 2 and 5 are teammates
const draw = (...rows: string[]): Board => ({
  w: rows[0].length,
  h: rows.length,
  cells: Uint8Array.from(rows.join(""), (c) => (c === "." ? 0 : Number(c))),
});
const show = ({ w, h, cells }: Board) =>
  Array.from({ length: h }, (_, y) => [...cells.slice(y * w, y * w + w)].map((v) => v || ".").join(""));

/** Life the slow, obvious way, with no colors. */
function plain(alive: Set<string>, w: number, h: number): Set<string> {
  const next = new Set<string>();
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let n = 0;
      for (const [dx, dy] of [
        [-1, -1],
        [0, -1],
        [1, -1],
        [-1, 0],
        [1, 0],
        [-1, 1],
        [0, 1],
        [1, 1],
      ])
        // prettier-ignore
        if (alive.has(`${(x + dx + w) % w},${(y + dy + h) % h}`)) n++;
      if (n === 3 || (n === 2 && alive.has(`${x},${y}`))) next.add(`${x},${y}`);
    }
  return next;
}

describe("the Life engine", () => {
  it("leaves a block alone", () => {
    const block = draw("......", ".22...", ".22...", "......");
    expect(show(finish(block, COLORS, 10))).toEqual(show(block));
  });
  it("turns a blinker back and forth", () => {
    const [a, b, c] = run(draw(".....", ".....", ".333.", ".....", "....."), COLORS, 2);
    expect(show(b)).toEqual([".....", "..3..", "..3..", "..3..", "....."]);
    expect(show(c)).toEqual(show(a));
  });
  it("moves a glider one cell diagonally every 4 generations, and around the edges", () => {
    const glider = draw(".2......", "..2.....", "222.....", "........", "........", "........", "........", "........");
    expect(show(finish(glider, COLORS, 4)).slice(1, 4)).toEqual(["..2.....", "...2....", ".222...."]);
    expect(show(finish(glider, COLORS, 32))).toEqual(show(glider));
  });
  it("matches standard Life when colors are ignored", () => {
    const rng = mulberry32(5);
    for (const [w, h] of [
      [24, 24],
      [36, 24],
      [17, 9],
    ]) {
      // prettier-ignore
      let board = emptyBoard(w, h);
      board.cells.forEach((_, i) => (board.cells[i] = rng() < 0.35 ? 1 + Math.floor(rng() * 5) : 0));
      let alive = new Set<string>();
      board.cells.forEach((v, i) => v && alive.add(`${i % w},${Math.floor(i / w)}`));
      for (let g = 0; g < 40; g++) {
        board = step(board, COLORS, g);
        alive = plain(alive, w, h);
        const got = [...board.cells].flatMap((v, i) => (v ? [`${i % w},${Math.floor(i / w)}`] : []));
        expect(got.sort()).toEqual([...alive].sort());
      }
    }
  });
  it("never changes the color of a cell that survives", () => {
    const next = step(draw("....", ".23.", ".42.", "...."), COLORS);
    expect(show(next)).toEqual(["....", ".23.", ".42.", "...."]);
  });
});

describe("the color of a newborn", () => {
  const born = (a: number, b: number, c: number, chance = 0) => childOf(a, b, c, COLORS, chance);
  it("is the one at least two parents share, in any order", () => {
    expect(born(3, 3, 3)).toBe(3);
    for (const [a, b, c] of [[2, 2, 3], [2, 3, 2], [3, 2, 2]]) expect(born(a, b, c, a)).toBe(2); // prettier-ignore
    expect(born(3, 3, WILD)).toBe(3);
    expect(born(WILD, 3, WILD)).toBe(WILD);
  });
  it("is wild when all three differ", () => {
    expect(born(2, 3, 4)).toBe(WILD);
    expect(born(WILD, 3, 4)).toBe(WILD);
  });
  it("counts teammates as one color, and credits whoever has more parents", () => {
    for (let chance = 0; chance < 6; chance++) {
      expect([2, 5]).toContain(born(2, 5, 3, chance));
      expect(born(2, 5, 5, chance)).toBe(5);
      expect(born(2, 5, 2, chance)).toBe(2);
    }
  });
  it("splits a tie between teammates evenly, whichever side they're on", () => {
    // One parent from each teammate and one rival, tried all over a big board.
    const credit = { 2: 0, 5: 0 };
    const size = 80;
    for (const [left, right] of [
      [2, 5],
      [5, 2],
    ]) {
      // prettier-ignore
      const board = emptyBoard(size, size);
      for (let y = 2; y < size; y += 5)
        for (let x = 2; x < size; x += 5) {
          board.cells[y * size + x - 1] = left;
          board.cells[y * size + x + 1] = right;
          board.cells[(y - 1) * size + x] = 3;
        }
      for (let g = 0; g < 10; g++) {
        const next = step(board, COLORS, g);
        for (let y = 2; y < size; y += 5) for (let x = 2; x < size; x += 5) credit[next.cells[y * size + x] as 2 | 5]++;
      }
    }
    const share = credit[2] / (credit[2] + credit[5]);
    expect(share).toBeGreaterThan(0.47);
    expect(share).toBeLessThan(0.53);
  });
});

describe("a zone", () => {
  it("packs into a short string and back", () => {
    const rng = mulberry32(9);
    for (let n = 0; n < 200; n++) {
      const cells = Array.from({ length: ZONE_CELLS }, (_, i) => i).filter(() => rng() < 0.2);
      const text = packZone(cells);
      expect(text).toHaveLength(11);
      expect(unpackZone(text)).toEqual(cells);
      expect(packZone([...cells].reverse())).toBe(text);
    }
  });
  it("refuses anything that isn't one", () => {
    for (const bad of [null, 5, "", "AAAA", "AAAAAAAAAAAA", "AAAAAAAAAA!", "AAAAAAAAAA_", ["A"]])
      expect(unpackZone(bad)).toBeNull();
  });
  it("runs alone with room to spare: an escaping glider is still there at the end", () => {
    const glider = [1, 10, 16, 17, 18];
    expect(countAlone(glider, [], 50)).toBe(5);
    const boards = runAlone(glider, [], 50);
    expect(boards).toHaveLength(51);
    expect(tally(boards[50], MINE)[MINE]).toBe(5);
  });
  it("counts only your own cells, not the wild ones", () => {
    expect(countAlone([0, 1, 8, 9], [54, 55, 62, 63], 30)).toBe(4);
    expect(countAlone([], [54, 55, 62, 63], 30)).toBe(0);
  });
});
