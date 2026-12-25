import { describe, expect, it } from "vitest";
import { isOnLine, lineText, lineTex, lineThrough, P, rat } from ".";

describe("lines from rise and run", () => {
  it("works out the worked example exactly: slope 3/2 through (-4, -1)", () => {
    const line = lineThrough([-4, -1], { rise: 3, run: 2 });
    expect(line).toEqual({ kind: "slope", slope: rat(3, 2), intercept: rat(5) });
    expect(lineTex(line)).toBe("y = \\frac{3}{2}x + 5");
    expect(lineText(line)).toBe("y = 3/2 x + 5");
  });

  it.each([
    [[0, 0], { rise: 0, run: 1 }, "y = 0"],
    [[2, 4], { rise: 0, run: 3 }, "y = 4"],
    [[2, 2], { rise: 1, run: 1 }, "y = x"],
    [[1, 0], { rise: -2, run: 2 }, "y = -x + 1"],
    [[1, 1], { rise: 1, run: 3 }, "y = 1/3 x + 2/3"],
    [[1, 1], { rise: 4, run: 2 }, "y = 2x - 1"],
    [[-3, 5], { rise: 1, run: 0 }, "x = -3"],
  ] as const)("line through %j with %j is %s", (p, dir, text) => {
    expect(lineText(lineThrough(p, dir))).toBe(text);
  });

  it("agrees with its own equation at every lattice point", () => {
    for (let rise = -6; rise <= 6; rise++)
      for (let run = 1; run <= 6; run++) {
        const base = [3, -2] as const;
        const line = lineThrough(base, { rise, run });
        if (line.kind !== "slope") throw new Error("expected a slope");
        for (let x = -10; x <= 10; x++)
          for (let y = -10; y <= 10; y++) {
            const value = P.evaluate([line.intercept, line.slope], x);
            expect(isOnLine(base, { rise, run }, [x, y])).toBe(value.d === 1 && value.n === y);
          }
      }
  });

  it("refuses a line with no direction", () => {
    expect(() => lineThrough([0, 0], { rise: 0, run: 0 })).toThrow(RangeError);
  });
});

describe("polynomials", () => {
  it("can use any variable name", () => {
    expect(P.toTex(P.poly(1, 3))).toBe("3n+1");
    expect(P.toTex(P.poly(1, 3), "x")).toBe("3x+1");
  });
});
