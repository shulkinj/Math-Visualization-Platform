import { describe, expect, it } from "vitest";
import {
  describeSide,
  fastPlane,
  onBoundary,
  satisfies,
  satisfiesAll,
  testPoint,
  toInequalityTex,
  toInequalityText,
  toPointSlopeTex,
  toSystemTex,
  toSystemText,
  valueAt,
  type HalfPlane,
} from "./halfplane";

const plane = (
  stake: [number, number],
  rise: number,
  run: number,
  side: 1 | -1 = 1,
  boundary: HalfPlane["boundary"] = "dashed",
): HalfPlane => ({ stake, dir: { rise, run }, side, boundary });
const steep = plane([-2, 1], 3, 2);
const solid = (h: HalfPlane): HalfPlane => ({ ...h, boundary: "solid" });
const flip = (h: HalfPlane): HalfPlane => ({ ...h, side: h.side === 1 ? -1 : 1 });

describe("a half-plane with slope 3/2 through (-2, 1)", () => {
  it("knows its sides and its boundary exactly", () => {
    expect(valueAt(steep, [0, 5])).toBeGreaterThan(0);
    expect(satisfies(steep, [0, 5])).toBe(true);
    expect(onBoundary(steep, [0, 4])).toBe(true);
    expect(satisfies(steep, [0, 4])).toBe(false);
    expect(satisfies(solid(steep), [0, 4])).toBe(true);
    expect(satisfies(flip(steep), [0, 5])).toBe(false);
    expect(satisfies(solid(flip(steep)), [0, 4])).toBe(true);
    expect(satisfies(flip(steep), [0, 3])).toBe(true);
  });
  it("is written in both forms", () => {
    expect(toInequalityTex(steep)).toBe("y > \\tfrac{3}{2}x + 4");
    expect(toInequalityTex(solid(flip(steep)))).toBe("y \\le \\tfrac{3}{2}x + 4");
    expect(toInequalityText(steep)).toBe("y > 3/2 x + 4");
    expect(toPointSlopeTex(steep)).toBe("y - 1 > \\tfrac{3}{2}(x + 2)");
    expect(describeSide(steep)).toBe("above");
    expect(describeSide(flip(steep))).toBe("below");
  });
  it("shows the substitution", () => {
    expect(testPoint(steep, [2, 7]).text).toBe("7 > 3/2*2 + 4 -> 7 > 7 -> false");
    expect(testPoint(solid(steep), [2, 7]).text).toBe("7 >= 3/2*2 + 4 -> 7 >= 7 -> true");
    expect(testPoint(steep, [2, 7]).onBoundary).toBe(true);
    expect(testPoint(steep, [-3, 1]).text).toBe("1 > 3/2*(-3) + 4 -> 1 > -1/2 -> true");
    expect(testPoint(steep, [2, 7]).tex).toEqual(["7 > \\tfrac{3}{2} \\cdot 2 + 4", "7 > 7"]);
  });
});

describe("other lines", () => {
  it("slope -1 through (1, 0), above, means x + y > 1", () => {
    const h = plane([1, 0], -1, 1);
    for (let x = -5; x <= 5; x++)
      for (let y = -5; y <= 5; y++) {
        expect(satisfies(h, [x, y])).toBe(x + y > 1);
        expect(satisfies(solid(h), [x, y])).toBe(x + y >= 1);
      }
    expect(toInequalityTex(h)).toBe("y > -x + 1");
    expect(toPointSlopeTex(h)).toBe("y > -(x - 1)");
    expect(testPoint(h, [3, 2]).text).toBe("2 > -(3) + 1 -> 2 > -2 -> true");
    expect(testPoint(h, [-3, 2]).text).toBe("2 > -(-3) + 1 -> 2 > 4 -> false");
  });
  it("vertical through (3, 0), left, means x < 3", () => {
    const h = plane([3, 0], 1, 0);
    expect(satisfies(h, [2, 9])).toBe(true);
    expect(satisfies(h, [3, 9])).toBe(false);
    expect(satisfies(solid(h), [3, 9])).toBe(true);
    expect(satisfies(h, [4, 9])).toBe(false);
    expect([h, solid(h), flip(h), solid(flip(h))].map(toInequalityTex)).toEqual(["x < 3", "x \\le 3", "x > 3", "x \\ge 3"]); // prettier-ignore
    expect(toPointSlopeTex(h)).toBe("x < 3");
    expect([h, flip(h)].map(describeSide)).toEqual(["left", "right"]);
    expect(testPoint(h, [2, 9]).text).toBe("2 < 3 -> true");
  });
  it("horizontal", () => {
    const h = plane([5, -2], 0, 3, 1, "solid");
    expect(toInequalityTex(h)).toBe("y \\ge -2");
    expect(toPointSlopeTex(h)).toBe("y + 2 \\ge 0");
    expect(testPoint(h, [4, -2]).text).toBe("-2 >= -2 -> true");
  });
  it("reduces fractions, whichever stake and step were chosen", () => {
    expect(toInequalityTex(plane([2, 2], 2, 4))).toBe("y > \\tfrac{1}{2}x + 1");
    expect(toInequalityTex(plane([0, 0], -6, 3))).toBe("y > -2x");
    expect(toInequalityTex(plane([1, 0], 2, 3))).toBe("y > \\tfrac{2}{3}x - \\tfrac{2}{3}");
    expect(toInequalityTex(plane([-2, 1], 6, 4))).toBe(toInequalityTex(steep));
  });
  it("the substitution always agrees with the exact test", () => {
    for (let rise = -6; rise <= 6; rise++)
      for (let run = 0; run <= 6; run++) {
        if (run === 0 && rise !== 1) continue;
        for (const side of [1, -1] as const)
          for (const boundary of ["solid", "dashed"] as const)
            for (let i = 0; i < 49; i++) {
              const p = [(i % 7) - 3, Math.floor(i / 7) - 3] as const;
              const h = plane([1, -2], rise, run, side, boundary);
              expect(testPoint(h, p).inside).toBe(satisfies(h, p));
              const { a, b, c, least } = fastPlane(h);
              expect(a * p[0] + b * p[1] + c >= least).toBe(satisfies(h, p));
            }
      }
  });
});

describe("two half-planes", () => {
  const band = [plane([0, -3], 1, 1, 1, "solid"), plane([0, 3], 1, 1, -1, "solid")];
  it("make the band x - 3 <= y <= x + 3", () => {
    expect(toSystemTex(band)).toBe("x - 3 \\le y \\le x + 3");
    expect(toSystemText([band[1], band[0]])).toBe("x - 3 <= y <= x + 3");
    expect([[0, 3], [0, -3], [0, 4], [0, -4]].map((p) => satisfiesAll(band, p as [number, number]))).toEqual([true, true, false, false]); // prettier-ignore
  });
  it("are joined by and when they aren't a band", () => {
    expect(toSystemText([band[0], plane([3, 0], 1, 0)])).toBe("y >= x - 3 and x < 3");
    // Facing away from each other is no band.
    expect(toSystemText([plane([0, 3], 0, 1), plane([0, -3], 0, 1, -1)])).toBe("y > 3 and y < -3");
  });
});
