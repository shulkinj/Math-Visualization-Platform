import { describe, expect, it } from "vitest";
import { clipLine } from "./clip";

describe("clipLine", () => {
  it("runs from edge to edge of the board", () => {
    expect(clipLine([0, 0], { rise: 1, run: 1 })).toEqual([
      [-10, -10],
      [10, 10],
    ]);
    expect(clipLine([3, 2], { rise: 0, run: 2 })).toEqual([
      [-10, 2],
      [10, 2],
    ]);
    expect(clipLine([3, 2], { rise: 1, run: 0 })).toEqual([
      [3, -10],
      [3, 10],
    ]);
    expect(clipLine([-4, -1], { rise: 3, run: 2 })).toEqual([
      [-10, -10],
      [expect.closeTo(10 / 3), 10],
    ]);
  });
});
