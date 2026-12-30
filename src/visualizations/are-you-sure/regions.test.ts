import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../core/math/random";
import { addDot, areaOf, isClear, linesOf, moveDot, nudgeDot, regionsOf, START } from "./regions";

const COUNTS = [1, 2, 4, 8, 16, 31];

/** Euler's way: 1, one more for each line, and one more for each crossing. */
function byCrossings(angles: readonly number[]) {
  const lines = linesOf(angles);
  let crossings = 0;
  lines.forEach(([a, b], i) =>
    lines.slice(i + 1).forEach(([c, d]) => {
      const side = (p: readonly number[], q: readonly number[], r: readonly number[]) =>
        Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
      const apart = [a, b].every((p) => [c, d].every((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-9));
      if (apart && side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b)) crossings++;
    }),
  );
  return 1 + lines.length + crossings;
}

describe("regions of a circle", () => {
  it("are 1, 2, 4, 8, 16 and then 31, counted from the drawing", () => {
    expect(START.map((_, i) => regionsOf(START.slice(0, i + 1)).length)).toEqual(COUNTS);
    expect(START.map((_, i) => byCrossings(START.slice(0, i + 1)))).toEqual(COUNTS);
  });
  it("cover the whole circle", () => {
    const all = regionsOf(START).reduce((sum, r) => sum + areaOf(r), 0);
    expect(all).toBeCloseTo(Math.PI, 1);
  });
  it("starts clear at every step", () => {
    let dots: number[] = [];
    for (const [i] of START.entries()) {
      dots = addDot(dots);
      expect(isClear(dots)).toBe(true);
      expect(dots).toEqual(START.slice(0, i + 1));
    }
  });
  it("loses one when three lines meet, which moving a dot can never do", () => {
    const even = [0, 60, 120, 180, 240, 300];
    expect(regionsOf(even)).toHaveLength(30);
    expect(isClear(even)).toBe(false);
    const nearly = [0, 60, 120, 180, 240, 320];
    expect(moveDot(nearly, 5, 300)).toBe(nearly);
  });
  it("stays at its count however the dots are dragged or nudged", () => {
    const rand = mulberry32(5);
    for (let run = 0; run < 60; run++) {
      let dots: readonly number[] = [];
      for (let n = 1; n <= 6; n++) {
        dots = addDot(dots);
        for (let k = 0; k < 12; k++) {
          const i = Math.floor(rand() * n);
          dots = rand() < 0.5 ? moveDot(dots, i, rand() * 360) : nudgeDot(dots, i, rand() < 0.5 ? 1 : -1);
        }
        expect(regionsOf(dots)).toHaveLength(COUNTS[n - 1]);
      }
    }
  });
  it("can always be nudged on to a new place, unless another dot is in the way", () => {
    let dots: readonly number[] = START;
    for (let k = 0; k < 40; k++) dots = nudgeDot(dots, 0, 1);
    expect(dots[0]).not.toBe(START[0]);
    expect(isClear(dots)).toBe(true);
  });
});
