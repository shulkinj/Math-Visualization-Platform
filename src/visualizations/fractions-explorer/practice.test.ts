import { expect, it } from "vitest";
import type { Move } from "./logic";
import practice from "./practice";

const check = (problem: string, moves: Move[]) => {
  const { correct, longWay = false } = practice.check({ problem }, { moves });
  return { correct, longWay };
};
const group = (k: number): Move => ({ kind: "group", which: "a", k });

it("calls simplifying in more steps than needed the long way, but still right", () => {
  expect(check("8/12", [group(4)])).toEqual({ correct: true, longWay: false });
  expect(check("8/12", [group(2), group(2)])).toEqual({ correct: true, longWay: true });
  // Unfinished isn't long, just unfinished.
  expect(check("8/12", [group(2)])).toEqual({ correct: false, longWay: false });
});
