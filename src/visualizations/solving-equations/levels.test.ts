import { describe, expect, it } from "vitest";
import { parseEquation, shortestPath, status, type Equation } from "../../core/algebra";
import { LEVELS } from "./levels";

const parse = (s: string): Equation => {
  const r = parseEquation(s);
  if (!r.ok) throw new Error(r.error);
  return r.eq;
};

describe("built-in levels", () => {
  it("have the expected fewest-move counts", () => {
    expect(LEVELS.map((l) => shortestPath(parse(l.eq)))).toEqual([2, 1, 3, 3, 4, 3, 4, 5, 2, 3]);
  });

  it("all parse and are unsolved at the start", () => {
    for (const l of LEVELS) expect(status(parse(l.eq)).kind).toBe("solving");
  });
});
