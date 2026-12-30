import { describe, expect, it } from "vitest";
import { walkProblem } from "../../core/puzzles";
import { firstLoose } from "../../core/proofs";
import { argumentFor, truthFor } from "./arguments";
import { ALL_FLAWS, ARGUABLE } from "./flaws";
import { colorsOf, cover, coverLoop, loopOf, squaresOf, total, touch, unluckiest } from "./logic";
import practice, {
  choicesFor,
  explain,
  flawIn,
  readProblem,
  reviewArgument,
  worksOut,
  writeProblem,
  type DoneProblem,
  type ReviewProblem,
} from "./practice";
import { BIG, COLOR_WALK, HANDS_WALK, REASON_STEPS, SOCKS_WALK, TRY_WALK } from "./strings";

const some = (level: number, mode: string, seeds = 150): DoneProblem[] =>
  Array.from({ length: seeds }, (_, seed) => practice.generate({ seed, level, mode, count: 6 })).flat();
const reviews = (level: number) => some(level, "spot") as ReviewProblem[];

describe("puzzles", () => {
  it("can be done half the time, and each reason is as true as it claims to be", () => {
    for (const level of [1, 3]) {
      const all = some(level, "solve");
      const done = all.filter((p) => (p.kind === "pairs" || p.kind === "board") && worksOut(p)).length;
      expect(done).toBe(all.length / 2);
    }
    for (const p of some(3, "solve")) {
      if (p.kind !== "board") throw new Error("the wrong kind");
      const { light, dark } = colorsOf(p);
      expect(light === dark).toBe(cover(p) !== null);
      expect(squaresOf(p).some((s) => squaresOf(p).filter((t) => touch(p.cols, s, t)).length <= 2)).toBe(true);
    }
  });
  it("offers the right number, and never only one that could be it", () => {
    for (const p of some(2, "solve")) {
      if (p.kind !== "grab") throw new Error("the wrong kind");
      const choices = choicesFor(p);
      expect(choices).toContain(total(unluckiest(p.counts, p.goal)) + 1);
      expect(choices.length).toBeGreaterThanOrEqual(4);
    }
  });
  it("cover any board with one light and one dark square cut, along its loop", () => {
    for (const [rows, cols] of [
      [4, 4],
      [6, 6],
    ]) {
      const loop = loopOf({ rows, cols });
      expect(new Set(loop).size).toBe(rows * cols);
      loop.forEach((s, i) => expect(touch(cols, s, loop[(i + 1) % loop.length])).toBe(true));
      for (const a of loop)
        for (const b of loop) {
          const board = { rows, cols, cut: [a, b] };
          if (a >= b || colorsOf(board).light !== colorsOf(board).dark) continue;
          const dominoes = coverLoop(board);
          expect(dominoes.every(([x, y]) => touch(cols, x, y))).toBe(true);
          expect(dominoes.flat().sort((x, y) => x - y)).toEqual(squaresOf(board));
        }
    }
  });
});

describe("a classmate's argument", () => {
  const all = [1, 2, 3].flatMap(reviews);
  it("has every kind of mistake, in different places", () => {
    for (const level of [1, 2, 3]) {
      const found = reviews(level).map(flawIn);
      const kinds = new Set(found.map((f) => f.reason));
      expect(kinds.size).toBe(level === 2 ? 6 : 5);
      const places = [0, 1, 2, 3].map((s) => found.filter((f) => f.step === s).length / found.length);
      expect(Math.max(...places), `level ${level}: ${places}`).toBeLessThan(0.6);
      expect(places.filter((p) => p > 0.05).length).toBeGreaterThanOrEqual(3);
    }
  });
  it("has only one bad step: with it mended, every step follows from those before it", () => {
    for (const p of all) {
      const { lines, flaws } = reviewArgument(p);
      const { step, reason } = flawIn(p);
      const ids = p.lines.map((l) => l.split(".")[0]);
      expect(p.lines.filter((l) => l.includes(".")).length).toBeLessThanOrEqual(1);
      const loose = firstLoose(lines, ids);
      expect(loose).toBe(reason === "skipped" ? step : null);
      if (p.lines[step].includes(".")) {
        const flaw = flaws.find((f) => f.id === p.lines[step])!;
        // A bad reason leaves what the step says alone, except when the wrong number is carried on.
        if (flaw.says) expect(flaw.id).toBe("twice.once");
        if (!/limit|low|once/.test(flaw.id)) expect(p.said).toEqual(truthFor(p.about, p.arg));
      }
      for (const other of ALL_FLAWS) if (ARGUABLE[reason].includes(other)) expect(p.reasons).not.toContain(other);
    }
  });
  it("calls something false only when it's false here", () => {
    for (const p of all) {
      const bad = p.lines.find((l) => l.includes("."));
      const { about } = p;
      if (bad === "pair.untrue" && about.kind === "board") {
        const rows = Array.from({ length: about.rows }, (_, r) =>
          colorsOf(
            about,
            squaresOf(about).filter((s) => Math.floor(s / about.cols) === r),
          ),
        );
        expect(rows.some(({ light, dark }) => light !== dark)).toBe(true);
      }
      if (bad === "each.untrue" && about.kind === "pairs") expect(about.wants.some((w) => w !== 2)).toBe(true);
      if (bad === "most.limit" && about.kind === "grab" && "alike" in about.goal)
        expect(Math.min(...about.counts)).toBeLessThan(about.goal.alike - 1);
    }
  });
  it("is explained", () => {
    for (const p of all) {
      const { why, fix } = explain(p);
      for (const words of [why, fix, ...reviewArgument(p).lines.flatMap((l) => [l.says, reviewArgument(p).claim])]) {
        expect(words).not.toMatch(/undefined|NaN|“”/);
        expect(words).toMatch(/^[“A-Z\d].*[.?”]$/);
      }
    }
  });
});

describe("share links", () => {
  it("bring back the same problem, and refuse one that was changed", () => {
    for (const level of [1, 2, 3])
      for (const mode of ["solve", "spot"])
        for (const p of some(level, mode, 60)) expect(readProblem(writeProblem(p))).toEqual(p);
    const review = reviews(1)[0];
    for (const bad of [
      "",
      "null",
      "[]",
      "{",
      '{"kind":"board","rows":4,"cols":4,"cut":[0,1,2],"whys":["tried"]}',
      JSON.stringify({ ...review, said: [99] }),
      JSON.stringify({ ...review, lines: [...review.lines].reverse() }),
      JSON.stringify({ ...review, reasons: ["tried", "tried", "tried"] }),
      '{"kind":"pairs","story":"constructor","wants":[2,2,2,2,2]}',
      // Equal colors, but two corners share their only neighbor.
      '{"kind":"board","rows":4,"cols":4,"cut":[0,5,2,15],"whys":["settles","tried","counted","true"]}',
    ])
      expect(readProblem(bad)).toBeNull();
  });
});

describe("the Learn page", () => {
  it("asks questions with one right answer", () => {
    for (const step of [...TRY_WALK, ...COLOR_WALK, ...HANDS_WALK, ...SOCKS_WALK]) expect(walkProblem(step)).toBeNull();
  });
  it("gives the right numbers for the big board", () => {
    expect(squaresOf(BIG)).toHaveLength(62);
    expect(colorsOf(BIG)).toEqual({ light: 30, dark: 32 });
    expect(argumentFor({ kind: "board", ...BIG }, { arg: "no", said: [30, 32] }).lines.map((l) => l.id)).toEqual(
      REASON_STEPS.map((s) => s.id),
    );
  });
});
