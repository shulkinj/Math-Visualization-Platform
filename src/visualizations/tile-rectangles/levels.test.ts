import { describe, expect, it } from "vitest";
import { BOARD } from "../../components/tiles";
import { checkLevel, displayValue, findRectangles, L, X_TILES } from "../../core/tiles";
import { BUILT_IN, EXPLORE_EXAMPLES, levelFrom, MULTIPLY_EXAMPLES, readExamples } from "./examples";
import { LEVELS } from "./levels";

describe("challenge levels", () => {
  it("each stated answer (or impossibility) matches a full search", () => {
    for (const l of LEVELS) expect(checkLevel(l, X_TILES)).toBe(true);
  });

  it("levels 5 and 8 are the impossible ones", () => {
    expect(LEVELS.map((l, i) => (l.answer ? null : i + 1)).filter(Boolean)).toEqual([5, 8]);
  });

  it("every answer fits on the board", () => {
    for (const l of LEVELS) {
      for (const r of findRectangles(l.counts, X_TILES).filter((r) => !L.equal(r.h, L.len({ "1": 1 })))) {
        const w = displayValue(X_TILES, r.w);
        const h = displayValue(X_TILES, r.h);
        expect(Math.max(w, h) <= BOARD.build.w && Math.min(w, h) <= BOARD.build.h).toBe(true);
      }
    }
  });
});

describe("examples", () => {
  it("every built-in example can be used", () => {
    const all = readExamples([...EXPLORE_EXAMPLES, ...MULTIPLY_EXAMPLES].join(";"));
    expect(all.problems).toEqual([]);
    expect(all.pools.length).toBe(EXPLORE_EXAMPLES.length);
    expect(all.frames.length).toBe(MULTIPLY_EXAMPLES.length);
  });

  it("every explore example's most-square rectangle fits on the board", () => {
    for (const e of BUILT_IN.pools) {
      const [r] = findRectangles({ x2: e.a, x: e.b, "1": e.c }, X_TILES, 16);
      if (!r) continue; // impossible on purpose
      const w = displayValue(X_TILES, r.w);
      const h = displayValue(X_TILES, r.h);
      expect(Math.max(w, h) <= BOARD.build.w && Math.min(w, h) <= BOARD.build.h).toBe(true);
    }
  });

  it("sorts a teacher's examples by mode and explains the ones it skips", () => {
    const r = readExamples("x^2+6x+9; (2x+1)(x+4); x^2-4; 3x^2+x; (2x+4)(2x+4)");
    expect(r.pools.map((p) => p.label)).toEqual(["x² + 6x + 9"]);
    expect(r.frames.map((f) => f.label)).toEqual(["(2x + 1)(x + 4)"]);
    expect(r.problems.map((p) => p.src)).toEqual(["x^2-4", "3x^2+x", "(2x+4)(2x+4)"]);
  });

  it("turns a teacher's example into a challenge level with the right answer", () => {
    expect(levelFrom({ x2: 1, x: 6, "1": 9 }).answer).not.toBeNull();
    expect(levelFrom({ x2: 1, x: 2, "1": 3 }).answer).toBeNull();
  });
});
