import { describe, expect, it } from "vitest";
import { transformBoard, TRANSFORMS, transformRoute } from "../board";
import { play } from "../run";
import { problemsWith } from "./check";
import { DIFFICULTIES, LIBRARY, type Puzzle } from "./index";

const ALL = Object.values(LIBRARY).flatMap((l) => DIFFICULTIES.flatMap((d) => l[d]));

describe("the board library", () => {
  it.each(ALL.map((p) => [p.id, p] as const))("%s is fair, and its fewest turns are proved", (_, p: Puzzle) => {
    expect(problemsWith(p)).toEqual([]);
  });

  it("has enough of each for the longest game, and no two alike", () => {
    for (const library of Object.values(LIBRARY)) for (const d of DIFFICULTIES) expect(library[d]).toHaveLength(6);
    expect(new Set(ALL.map((p) => p.id)).size).toBe(ALL.length);
    expect(new Set(ALL.map((p) => p.rows.join())).size).toBe(ALL.length);
  });

  it("stays the same puzzle when it's turned or flipped", () => {
    for (const p of ALL)
      for (let t = 0; t < TRANSFORMS; t++) {
        const run = play(
          transformBoard(p, t),
          p.answer.map((r) => transformRoute(r, t)),
        );
        expect([p.id, t, run.done, run.turns]).toEqual([p.id, t, true, p.best]);
      }
  });
});
