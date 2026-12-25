import { describe, expect, it } from "vitest";
import { isParallel, isPerpendicular, mirrorLine, relate, slideLine, swapLine } from "./direction";
import { isOnLine, lineText, lineThrough, type Direction } from "./line";

const d = (rise: number, run: number): Direction => ({ rise, run });
const UP = d(1, 0);
const FLAT = d(0, 1);

describe("parallel and perpendicular", () => {
  it("compare slopes without dividing", () => {
    expect(isParallel(d(2, 1), d(4, 2))).toBe(true);
    expect(isParallel(d(2, 1), d(-2, -1))).toBe(true);
    expect(isParallel(d(2, 1), d(1, 2))).toBe(false);
    expect(isPerpendicular(d(2, 1), d(-1, 2))).toBe(true);
    expect(isPerpendicular(d(2, 1), d(1, 2))).toBe(false);
    expect(isPerpendicular(d(2, 1), d(-2, 1))).toBe(false);
  });

  it("work for vertical and flat lines", () => {
    expect(isPerpendicular(UP, FLAT)).toBe(true);
    expect(isParallel(UP, d(5, 0))).toBe(true);
    expect(isParallel(FLAT, d(0, 6))).toBe(true);
    expect(relate(UP, d(6, 1))).toBeNull();
  });

  it("are never both true, and never change with the order", () => {
    for (let a = -6; a <= 6; a++)
      for (let b = -6; b <= 6; b++) {
        expect(relate(d(a, 1), d(b, 2))).toBe(relate(d(b, 2), d(a, 1)));
        expect(isParallel(d(a, 1), d(b, 2)) && isPerpendicular(d(a, 1), d(b, 2))).toBe(false);
      }
  });
});

describe("moving a line", () => {
  const line = { from: [3, 2] as const, rise: 2, run: 1 };
  const text = (l: typeof line) => lineText(lineThrough(l.from, l));

  it("mirrors it across the y-axis", () => {
    const m = mirrorLine(line);
    expect(m).toEqual({ from: [-3, 2], rise: -2, run: 1 });
    expect(isOnLine(m.from, m, [-4, 4])).toBe(true);
    expect(mirrorLine({ from: [3, 2], ...UP })).toEqual({ from: [-3, 2], ...UP });
  });

  it("swaps x and y", () => {
    const s = swapLine(line);
    expect(s).toEqual({ from: [2, 3], rise: 1, run: 2 });
    expect(isOnLine(s.from, s, [6, 5])).toBe(true);
    expect(isOnLine(line.from, line, [6, 5])).toBe(false);
    expect(swapLine({ from: [3, 2], ...UP })).toEqual({ from: [2, 3], ...FLAT });
    expect(swapLine({ from: [3, 2], rise: -2, run: 1 })).toEqual({ from: [2, 3], rise: -1, run: 2 });
  });

  it("slides it: same slope, new intercept", () => {
    const from = { from: [1, 1] as const, rise: 2, run: 1 };
    expect(text(from as never)).toBe("y = 2x - 1");
    const to = slideLine(from, [3, -2]);
    expect(text(to as never)).toBe("y = 2x - 9");
    expect(isOnLine(to.from, to, [4, -1])).toBe(true);
  });

  it("does nothing when mirrored or swapped twice, for any line", () => {
    for (let rise = -6; rise <= 6; rise++)
      for (let run = 0; run <= 6; run++) {
        if (run === 0 && rise < 1) continue;
        const l = { from: [-5, 7] as const, rise, run };
        expect(mirrorLine(mirrorLine(l))).toEqual(l);
        expect(swapLine(swapLine(l))).toEqual(l);
      }
  });
});
