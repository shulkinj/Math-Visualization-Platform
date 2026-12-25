import { describe, expect, it } from "vitest";
import {
  addToBoth,
  equationTex,
  globalOptions,
  holdsAt,
  itemOptions,
  parseEquation,
  parseInequality,
  playCode,
  rat,
  scaleBoth,
  shortestPath,
  status,
  swapSides,
  type Equation,
} from ".";

const read = (text: string): Equation => {
  const r = parseInequality(text);
  if (!r.ok) throw new Error(r.error);
  return r.eq;
};
const tries = Array.from({ length: 81 }, (_, i) => rat(i - 40, 2));
const works = (eq: Equation) => tries.map((x) => holdsAt(eq, x));

describe("reading", () => {
  it("reads every sign, however it's typed", () => {
    for (const [text, tex] of [
      ["x < 3", "x < 3"],
      ["x>3", "x > 3"],
      ["2x <= 3", "2x \\le 3"],
      ["2x ≥ 3", "2x \\ge 3"],
      ["2x =< 3", "2x \\le 3"],
    ])
      expect(equationTex(read(text))).toBe(tex);
  });

  it("explains what it can't read", () => {
    for (const text of ["", "x + 3", "x = 3", "1 < x < 3", "2 < 3", "x < ", "x < y", "x << 3"])
      expect(parseInequality(text), text).toMatchObject({ ok: false });
    expect(parseEquation("x < 3")).toEqual({ ok: false, error: 'I don\'t understand "<".' });
  });
});

it("never changes which numbers work, whatever is clicked", () => {
  const starts = ["-2x + 3 < 11", "7 - 3x <= 1", "-(x + 4)/2 > x - 1", "4 - 2x >= 3(x - 2)", "3(x + 1) < 3x + 5"];
  for (const text of starts) {
    const start = read(text);
    let reached = [start];
    for (let depth = 0; depth < 3; depth++) {
      reached = reached.flatMap((eq) => {
        const options = [
          ...globalOptions(eq),
          ...(["left", "right"] as const).flatMap((s) => eq[s].flatMap((i) => itemOptions(eq, s, i.id))),
        ].map((o) => o.run());
        const free = [scaleBoth(eq, "mul", rat(-3)), scaleBoth(eq, "div", rat(-1, 2)), addToBoth(eq, "x", rat(-2))];
        return [...options, ...free].map(({ result, frames }) => {
          expect(works(result), `${equationTex(start)} became ${equationTex(result)}`).toEqual(works(start));
          expect(equationTex(frames.at(-1)!.eq)).toBe(equationTex(result));
          return result;
        });
      });
      reached = reached.slice(0, 60);
    }
  }
});

it("turns the sign around only for a negative or a swap, and says so", () => {
  const eq = read("-2x < 10");
  const divided = scaleBoth(eq, "div", rat(-2));
  expect(equationTex(divided.result)).toBe("x > -5");
  expect(divided.label).toContain("$<$ turned into $>$");
  expect(divided.frames.some((f) => f.flip)).toBe(true);
  expect(equationTex(scaleBoth(eq, "div", rat(2)).result)).toBe("-x < 5");
  expect(equationTex(swapSides(eq).result)).toBe("10 > -2x");
  expect(equationTex(addToBoth(eq, "c", rat(-3)).result)).toBe("-2x - 3 < 10 - 3");
});

it("knows the ending, whichever side x is on", () => {
  expect(status(read("4 > x"))).toMatchObject({ kind: "solved", rel: "<", value: rat(4) });
  expect(status(read("x >= 4"))).toMatchObject({ kind: "solved", rel: ">=" });
  const after = (text: string) =>
    status(
      playCode(playCode(read(text), { do: "item", side: "right", at: 0, key: "across" })!.result, {
        do: "whole",
        key: "combine",
      })!.result,
    );
  expect(after("x < x + 1")).toMatchObject({ kind: "all" });
  expect(after("x > x + 1")).toMatchObject({ kind: "none" });
  expect(after("x <= x")).toMatchObject({ kind: "all" });
  expect(after("x < x")).toMatchObject({ kind: "none" });
});

it("finds the shortest path", () => {
  expect(shortestPath(read("-2x < 10"))).toBe(1);
  expect(shortestPath(read("7 - 3x <= 1"))).toBe(3);
});
