import { describe, expect, it } from "vitest";
import { verdictFrom } from "./claims";
import { firstBreak, isPrime, valueAt } from "./Formula";
import { crossingsFor, linesFor, linesOf, regionsOf, START } from "./regions";
import { ARGUMENTS, ODDS_WALK, SORTS, TRIANGLE_WALK } from "./strings";

/** What the Learn page tells students, checked. */
describe("the Learn page", () => {
  it("counts regions as 1 + lines + crossings, in every column it shows", () => {
    for (let n = 1; n <= START.length; n++) {
      const dots = START.slice(0, n);
      expect(linesFor(n)).toBe(linesOf(dots).length);
      expect(1 + linesFor(n) + crossingsFor(n)).toBe(regionsOf(dots).length);
    }
    expect([linesFor(6), crossingsFor(6)]).toEqual([15, 15]);
    // Seven dots, drawn with no three lines crossing at one point.
    const seven = [0, 47, 101, 158, 207, 263, 311];
    expect(regionsOf(seven).length).toBe(57);
    expect([linesFor(7), crossingsFor(7)]).toEqual([21, 35]);
  });
  it.each([11, 17, 41])("n² + n + %i first breaks at one less, as that number times itself", (k) => {
    const n = firstBreak(k);
    expect(n).toBe(k - 1);
    expect(valueAt(n, k)).toBe(k * k);
    for (let m = 1; m < n; m++) expect(isPrime(valueAt(m, k))).toBe(true);
  });
  it("sorts one claim of each kind", () => {
    expect(SORTS.map((c) => verdictFrom(c, c.pool))).toEqual(["sometimes", "always", "never"]);
    for (const c of SORTS) for (const n of c.pool) expect(c.tells(n, c.holds(n))).not.toMatch(/-|NaN|\.\d{4}/);
  });
  it("has arguments of both kinds, and one right answer to each question", () => {
    expect(new Set(ARGUMENTS.map((a) => a.proves)).size).toBe(2);
    for (const q of [...ODDS_WALK, ...TRIANGLE_WALK]) expect(q.options.filter((o) => o.correct)).toHaveLength(1);
  });
});
