import { describe, expect, it } from "vitest";
import {
  addDiscoveries,
  addJump,
  applyStretch,
  flipDiscoveries,
  isZero,
  jumpNote,
  nearest,
  nudge,
  numTex,
  ONE,
  opposite,
  parseList,
  parseNum,
  pieces,
  reciprocal,
  same,
  stretchDiscoveries,
  stretchNote,
  termTex,
  val,
  windowFor,
  type FlipStep,
  type Num,
} from "./logic";

const all: Num[] = [];
for (let d = 1; d <= 6; d++) for (let n = -6; n <= 6; n++) all.push({ n, d });
const N = (s: string): Num => {
  const r = parseNum(s);
  if (!r.ok) throw new Error(r.error);
  return r.num;
};

describe("flips", () => {
  it("opposites add to 0 and undo themselves", () => {
    for (const x of all) {
      expect(isZero(addJump(x, opposite(x).n))).toBe(true);
      expect(opposite(opposite(x))).toEqual(x);
    }
    expect(Object.is(opposite({ n: 0, d: 1 }).n, 0)).toBe(true);
  });
  it("reciprocals multiply to 1 and undo themselves, except 0", () => {
    for (const x of all) {
      const r = reciprocal(x);
      if (x.n === 0) {
        expect(r).toBeNull();
        continue;
      }
      expect(r!.d).toBeGreaterThan(0);
      const land = applyStretch(x, { copies: Math.abs(r!.n), parts: r!.d, turn: r!.n < 0 });
      expect(same(land, ONE)).toBe(true);
      expect(reciprocal(r!)).toEqual(x);
    }
  });
});

describe("reading numbers", () => {
  it("reads whole numbers, negatives and fractions", () => {
    expect(N("3")).toEqual({ n: 3, d: 1 });
    expect(N("−4")).toEqual({ n: -4, d: 1 });
    expect(N(" -2 / 3 ")).toEqual({ n: -2, d: 3 });
    expect(N("2/4")).toEqual({ n: 2, d: 4 });
    expect(Object.is(N("-0").n, 0)).toBe(true);
  });
  it("rejects what it can't draw", () => {
    for (const s of ["", "x", "1/0", "7", "1/9", "1.5"]) expect(parseNum(s).ok, s).toBe(false);
  });
  it("reads a teacher's list, skipping mistakes", () => {
    expect(parseList("3, oops, -4, 3, 2/3", "1")).toEqual([N("3"), N("-4"), N("2/3")]);
    expect(parseList("nothing here", "1, 2")).toEqual([N("1"), N("2")]);
  });
  it("snaps to the nearest small fraction", () => {
    expect(nearest(0.34)).toEqual({ n: 1, d: 3 });
    expect(nearest(-1.49)).toEqual({ n: -3, d: 2 });
    expect(nearest(9)).toEqual({ n: 6, d: 1 });
    expect(nearest(0.01)).toEqual({ n: 0, d: 1 });
  });
});

describe("words", () => {
  it("writes numbers", () => {
    expect(numTex(N("-2/3"))).toBe("-\\frac{2}{3}");
    expect(termTex(N("-3"))).toBe("\\left(-3\\right)");
    expect(termTex(N("3"))).toBe("3");
    expect(pieces(1, 1)).toBe("1 step");
    expect(pieces(3, 2)).toBe("3 halves");
    expect(pieces(2, 3)).toBe("2 thirds");
  });
  it("describes where a jump landed", () => {
    expect(jumpNote(N("3"), -3)).toContain("Home!");
    expect(jumpNote(N("3"), -2)).toContain("1 step away");
    expect(jumpNote(N("3"), -5)).toContain("past home by 2 steps");
    expect(jumpNote(N("-4"), -1)).toContain("further away");
    expect(jumpNote(N("-4"), 4)).toContain("Home!");
  });
  it("describes where a stretch landed", () => {
    const go = (x: string, copies: number, parts: number, turn = false) => stretchNote(N(x), { copies, parts, turn });
    expect(go("2/3", 3, 2)).toContain("Home!");
    expect(go("2/3", 6, 4)).toContain("Home!");
    expect(go("-2", 1, 2, true)).toContain("Home!");
    expect(go("3", 2, 2)).toContain("changes nothing");
    expect(go("3", 2, 1)).toContain("bigger than 1");
    expect(go("2/3", 1, 1)).not.toContain("Home!");
    expect(go("3", 1, 3, true)).toContain("other side of 0");
    expect(go("0", 5, 1)).toContain("Still at 0");
  });
  it("has a nudge for every number", () => {
    for (const x of all)
      for (const tab of ["add", "multiply"] as const) expect(nudge(tab, x)).not.toMatch(/undefined|NaN/);
  });
});

describe("the window on the line", () => {
  it("holds everything, with 0 and 1 in view", () => {
    for (const x of all) {
      const [lo, hi] = windowFor([val(x), val(x) * 6]);
      expect(lo).toBeLessThan(Math.min(0, val(x) * 6));
      expect(hi).toBeGreaterThan(Math.max(1, val(x) * 6));
    }
  });
});

describe("discoveries", () => {
  it("adding", () => {
    expect(addDiscoveries(N("3"), [N("3")])).toEqual({});
    expect(addDiscoveries(N("-4"), [N("-4")])["add-left"]).toContain("right");
    expect(addDiscoveries(N("2/3"), [N("2/3")])["add-parts"]).toBeTruthy();
    expect(addDiscoveries(N("5"), [N("3"), N("3"), N("5")])["add-any"]).toBeUndefined();
    expect(addDiscoveries(N("5"), [N("3"), N("1"), N("5")])["add-any"]).toBeTruthy();
  });
  it("multiplying", () => {
    const go = (x: string, copies: number, parts: number, turn: boolean, zero = 0) =>
      stretchDiscoveries(N(x), { copies, parts, turn }, [], zero);
    expect(go("3", 3, 1, true)["mul-jump"]).toContain("-9");
    expect(go("1/2", 2, 1, false)["mul-small"]).toBeTruthy();
    expect(go("0", 5, 1, false, 2)).toEqual({});
    expect(go("0", 5, 1, false, 3)["mul-zero"]).toBeTruthy();
    expect(go("-2", 1, 2, true)["mul-jump"]).toBeUndefined();
  });
  it("flipping", () => {
    const path = (start: string, ...flips: ("opposite" | "reciprocal")[]) => {
      const out: FlipStep[] = [{ by: null, at: N(start) }];
      for (const by of flips) {
        const at = out[out.length - 1].at;
        out.push({ by, at: by === "opposite" ? opposite(at) : reciprocal(at)! });
      }
      return flipDiscoveries(out);
    };
    expect(path("2/3", "opposite")).toEqual({});
    expect(path("2/3", "opposite", "opposite")["flip-twice"]).toBeTruthy();
    expect(path("1", "reciprocal")["flip-still"]).toBeTruthy();
    expect(path("1", "reciprocal", "reciprocal")["flip-twice"]).toBeUndefined();
    expect(path("-1/5", "reciprocal")["flip-tiny"]).toContain("-5");
    expect(path("2/3", "opposite", "reciprocal", "opposite")["flip-loop"]).toBeUndefined();
    expect(path("2/3", "opposite", "reciprocal", "opposite", "reciprocal")["flip-loop"]).toContain("Only 4");
  });
});
