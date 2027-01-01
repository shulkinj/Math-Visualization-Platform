import { describe, expect, it } from "vitest";
import { LEVELS } from "./levels";
import {
  answer,
  applyMove,
  candidateMoves,
  countChoices,
  fewestMoves,
  isDone,
  mixedTex,
  parseProblem,
  pieceName,
  sameValue,
  splitLimit,
  SPLITS,
  startState,
  type FState,
  type Move,
  type Problem,
} from "./logic";

const parse = (src: string): Problem => {
  const r = parseProblem(src);
  if (!r.ok) throw new Error(`${src}: ${r.error}`);
  return r.problem;
};

function play(p: Problem, moves: Move[]): FState {
  let s = startState(p);
  for (const m of moves) {
    const r = applyMove(p, s, m);
    if (!r.ok) throw new Error(r.feedback);
    s = r.state;
  }
  return s;
}

describe("parsing", () => {
  it("reads every operation", () => {
    expect(parse("1/2 + 1/3")).toEqual({ op: "add", a: { n: 1, d: 2 }, b: { n: 1, d: 3 } });
    expect(parse("5/6 − 1/3").op).toBe("sub");
    expect(parse("2/3 × 3/4").op).toBe("mul");
    expect(parse("2/3 * 3/4").op).toBe("mul");
    expect(parse("2/3 x 3/4").op).toBe("mul");
    expect(parse("2 ÷ 2/3")).toEqual({ op: "div", a: { n: 2, d: 1 }, b: { n: 2, d: 3 } });
    expect(parse("3/4 : 1/4").op).toBe("div");
    expect(parse(" 6 / 8 ")).toEqual({ op: "reduce", a: { n: 6, d: 8 }, b: null });
  });

  it("explains what it can't do", () => {
    for (const bad of [
      "",
      "1/0",
      "1/2 +",
      "1/13 + 1/2",
      "1/25",
      "0/4",
      "1/3 - 1/2",
      "1/2 - 1/2",
      "3/2 × 1/2",
      "4",
      "7/8 × 5/6",
      "3 ÷ 1/5",
    ])
      expect(parseProblem(bad).ok, bad).toBe(false);
  });

  it("accepts every built-in level", () => {
    for (const list of Object.values(LEVELS))
      for (const l of list) expect(parseProblem(l.problem).ok, l.problem).toBe(true);
  });
});

describe("moves", () => {
  it("adds once the pieces match, and simplifies", () => {
    const p = parse("1/2 + 1/3");
    const s = play(p, [{ kind: "split", which: "a", k: 3 }, { kind: "split", which: "b", k: 2 }, { kind: "combine" }]);
    expect(s.result).toEqual({ n: 5, d: 6 });
    expect(isDone(p, s)).toBe(true);
  });

  it("won't add pieces of different sizes, or tops and bottoms", () => {
    const p = parse("1/2 + 1/3");
    expect(applyMove(p, startState(p), { kind: "combine" }).ok).toBe(false);
    const naive = applyMove(p, startState(p), { kind: "naive" });
    expect(naive.ok).toBe(false);
    if (!naive.ok) expect(naive.feedback).toContain("\\frac{2}{5}");
  });

  it("only groups when the shading fills whole groups", () => {
    const p = parse("6/8");
    expect(applyMove(p, startState(p), { kind: "group", which: "a", k: 4 }).ok).toBe(false);
    const s = play(p, [{ kind: "group", which: "a", k: 2 }]);
    expect(s.a).toEqual({ n: 3, d: 4 });
    expect(isDone(p, s)).toBe(true);
  });

  it("divides by measuring in common pieces", () => {
    const p = parse("2 ÷ 2/3");
    const s = play(p, [{ kind: "split", which: "a", k: 3 }, { kind: "combine" }]);
    expect(s.result).toEqual({ n: 6, d: 2 });
    expect(isDone(p, s)).toBe(false);
    const done = play(p, [
      { kind: "split", which: "a", k: 3 },
      { kind: "combine" },
      { kind: "group", which: "r", k: 2 },
    ]);
    expect(done.result).toEqual({ n: 3, d: 1 });
    expect(isDone(p, done)).toBe(true);
  });

  it("multiplies by counting the overlap, and only takes the right count", () => {
    const p = parse("2/3 × 3/4");
    const across = play(p, [{ kind: "across" }]);
    for (const guess of countChoices(across)) {
      const r = applyMove(p, across, { kind: "count", guess });
      expect(r.ok).toBe(guess.n === 6 && guess.d === 12);
    }
  });

  it("offers exactly one right count among distinct choices", () => {
    for (const l of LEVELS.mul) {
      const p = parse(l.problem);
      const across = play(p, [{ kind: "across" }]);
      for (let seed = 0; seed < 3; seed++) {
        const choices = countChoices(across, seed);
        expect(choices.length).toBeGreaterThanOrEqual(2);
        expect(new Set(choices.map((f) => `${f.n}/${f.d}`)).size).toBe(choices.length);
        expect(choices.filter((g) => applyMove(p, across, { kind: "count", guess: g }).ok)).toHaveLength(1);
      }
    }
  });
});

describe("every level", () => {
  it("can be finished, and every finish has the right value", () => {
    for (const list of Object.values(LEVELS))
      for (const l of list) {
        const p = parse(l.problem);
        expect(fewestMoves(p), l.problem).not.toBeNull();
      }
  });

  it("never changes the value of a fraction with a split or a group", () => {
    for (const list of Object.values(LEVELS))
      for (const l of list) {
        const p = parse(l.problem);
        const s = startState(p);
        for (const m of candidateMoves(p, s)) {
          const r = applyMove(p, s, m);
          if (!r.ok || (m.kind !== "split" && m.kind !== "group")) continue;
          expect(sameValue(r.state.a, s.a)).toBe(true);
          if (s.b) expect(sameValue(r.state.b!, s.b)).toBe(true);
        }
      }
  });

  it("reaches the true answer on the shortest path", () => {
    for (const list of Object.values(LEVELS))
      for (const l of list) {
        const p = parse(l.problem);
        // Walk greedily by the search: at each step take a move that keeps the remaining count dropping.
        let s = startState(p);
        let left = fewestMoves(p)!;
        while (!isDone(p, s)) {
          const step = candidateMoves(p, s)
            .map((m) => applyMove(p, s, m))
            .find((r) => r.ok && fewestMoves(p, r.state) === left - 1);
          if (!step || !step.ok) throw new Error(`stuck on ${l.problem}`);
          s = step.state;
          left--;
        }
        const final = p.op === "reduce" ? s.a : s.result!;
        expect(final, l.problem).toEqual(answer(p));
      }
  });
});

describe("words", () => {
  it("names piece sizes", () => {
    expect(pieceName(2)).toBe("halves");
    expect(pieceName(4)).toBe("quarters");
    expect(pieceName(6)).toBe("sixths");
    expect(pieceName(12)).toBe("twelfths");
    expect(pieceName(20)).toBe("twentieths");
    expect(pieceName(24)).toBe("twenty-fourths");
    expect(pieceName(30, false)).toBe("thirtieth");
  });
  it("writes mixed numbers", () => {
    expect(mixedTex({ n: 17, d: 12 })).toBe("1\\tfrac{5}{12}");
    expect(mixedTex({ n: 6, d: 2 })).toBe("3");
    expect(mixedTex({ n: 2, d: 3 })).toBe("\\frac{2}{3}");
  });
});

describe("limits", () => {
  it("never offers a problem that can't be finished", () => {
    // 1/2 and 1/7 would need a split into 7, which isn't there, and 1/11 + 1/12 needs 132 pieces.
    for (const bad of ["1/2 + 1/7", "1/11 + 1/12", "1/2 - 1/7", "1/2 ÷ 1/7"])
      expect(parseProblem(bad).ok, bad).toBe(false);
    // Grouping 7/7 into a whole first makes the last one possible.
    for (const good of ["6/12 + 1/9", "1/7 + 1/7", "1/12 + 1/9", "7/7 + 1/2"])
      expect(parseProblem(good).ok, good).toBe(true);
    for (let a = 1; a <= 12; a++)
      for (let b = 1; b <= 12; b++)
        for (const sign of ["+", "÷"]) {
          const r = parseProblem(`1/${a} ${sign} 1/${b}`);
          if (r.ok) expect(fewestMoves(r.problem), `1/${a} ${sign} 1/${b}`).not.toBeNull();
        }
  });

  it("says why each split that's too small can't be done, and only those", () => {
    for (const src of ["1/2 + 1/3", "3/4 - 1/6", "2 ÷ 2/3", "6/8"]) {
      const p = parse(src);
      const seen = new Map([[JSON.stringify(startState(p)), startState(p)]]);
      for (const s of seen.values()) {
        for (const which of p.b ? (["a", "b"] as const) : (["a"] as const)) {
          if (s.result) continue;
          for (const k of SPLITS) {
            const allowed = applyMove(p, s, { kind: "split", which, k }).ok;
            expect(splitLimit(p, s, which, k) === null, `${src} ${JSON.stringify(s)} ${k}`).toBe(allowed);
          }
        }
        for (const m of candidateMoves(p, s)) {
          const r = applyMove(p, s, m);
          if (r.ok) seen.set(JSON.stringify(r.state), r.state);
        }
      }
      expect(seen.size).toBeGreaterThan(3);
    }
  });

  it("points the right way", () => {
    const p = parse("1/2 + 1/3");
    const at = (a: number, b: number) => ({ ...startState(p), a: { n: a / 2, d: a }, b: { n: b / 3, d: b } });
    expect(splitLimit(p, at(24, 3), "a", 2)).toMatch(/^48 pieces .* Press Undo/);
    expect(splitLimit(p, at(12, 3), "a", 4)).toContain("Try a smaller split");
    expect(splitLimit(p, at(24, 24), "a", 2)).toContain("ready to go on");
    expect(splitLimit(parse("12/18"), startState(parse("12/18")), "a", 3)).toContain("group them");
  });
});
