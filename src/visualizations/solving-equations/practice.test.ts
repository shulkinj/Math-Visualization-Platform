import { expect, it } from "vitest";
import { equationTex, parseEquation, shortestPath, status } from "../../core/algebra";
import examples from "./practice.examples";
import type { SolvingProblem, SolvingResponse } from "../../core/solving";
import practice, { replay } from "./practice";

it("only gives equations the activity's own steps can finish, within a few moves", () => {
  for (const { id: level } of practice.levels)
    for (let seed = 0; seed < 12; seed++)
      for (const { equation } of practice.generate({ seed, level, count: 3 })) {
        const r = parseEquation(equation);
        if (!r.ok) throw new Error(r.error);
        const moves = shortestPath(r.eq, 7, 20000);
        expect(moves, equation).not.toBeNull();
        if (level === 1) expect(moves, equation).toBeLessThanOrEqual(2);
      }
}, 60_000);

it("mixes the three kinds of ending", () => {
  for (let seed = 0; seed < 50; seed++) {
    const ends = practice
      .generate({ seed, level: 6, count: 6 })
      .map((p: SolvingProblem) => practice.check(p, examples.solve(p)).detail!.split(",")[0]);
    for (const end of ["No solution", "Every number works"]) expect(ends.filter((e) => e === end)).toHaveLength(2);
  }
});

it("plays saved steps again, and stops at one that can't be played", () => {
  const steps = replay("2x + 3 = 11", [
    { do: "item", side: "left", at: 1, key: "both" },
    { do: "whole", key: "combine" },
    { do: "item", side: "left", at: 0, key: "iso" },
  ]);
  expect(steps.map(equationTex)).toEqual(["2x + 3 = 11", "2x = 11 - 3", "2x = 8", "x = 4"]);
  expect(status(steps.at(-1)!)).toMatchObject({ kind: "solved" });
  expect(replay("x = 4 + 1", [{ do: "item", side: "left", at: 9, key: "across" }])).toHaveLength(1);
});

it("finds the answer from the moves, however long the path", () => {
  const p: SolvingProblem = { mode: "avoid", equation: "4x = 2", skill: "eq.one-step" };
  const divide = { do: "item", side: "left", at: 0, key: "iso" } as const;
  const swap = { do: "whole", key: "swap" } as const;
  expect(practice.check(p, { moves: [divide] })).toMatchObject({ correct: true, detail: "x = 1/2, in 1 move" });
  expect(practice.check(p, { moves: [swap, swap, divide] })).toMatchObject({
    correct: true,
    detail: "x = 1/2, in 3 moves",
  });
  expect(practice.check(p, { moves: [swap] })).toMatchObject({ correct: false, detail: "Not finished" });
});

it("accepts moves that do nothing, because the activity allows them", () => {
  const p: SolvingProblem = { mode: "avoid", equation: "x + 1 = 3", skill: "eq.one-step" };
  const moves = [
    { do: "scale", op: "mul", n: 1, d: 1 },
    { do: "item", side: "left", at: 1, key: "both" },
    { do: "whole", key: "combine" },
  ];
  expect(practice.check(p, practice.parseResponse({ moves })!)).toMatchObject({ correct: true });
});

it("calls a clearly longer solution the long way, but still right", () => {
  const detour = [
    { do: "scale", op: "mul", n: 2, d: 1 },
    { do: "scale", op: "div", n: 2, d: 1 },
  ] as const;
  const divide = { do: "item", side: "left", at: 0, key: "iso" } as const;
  const swap = { do: "whole", key: "swap" } as const;
  const said = (mode: SolvingProblem["mode"], moves: SolvingResponse["moves"]) => {
    const { correct, longWay = false } = practice.check(
      { mode, equation: "4x = 2", skill: "eq.one-step", ...(mode === "shortest" && { fewest: 1 }) },
      { moves },
    );
    return { correct, longWay };
  };
  // Two extra moves are ordinary, and so is any amount of turning it around.
  expect(said("avoid", [...detour, divide])).toEqual({ correct: true, longWay: false });
  expect(said("avoid", [swap, swap, swap, swap, divide])).toEqual({ correct: true, longWay: false });
  expect(said("avoid", [...detour, ...detour, divide])).toEqual({ correct: true, longWay: true });
  // Shortest path is about the count, so there any extra move is.
  expect(said("shortest", [divide])).toEqual({ correct: true, longWay: false });
  expect(said("shortest", [swap, swap, divide])).toEqual({ correct: true, longWay: true });
});
