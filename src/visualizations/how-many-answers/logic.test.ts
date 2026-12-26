import { describe, expect, it } from "vitest";
import { agreed, allWays, byAnswer, keepsMeaning, read, ready, show, tap, write, writeLine, type Line } from "./logic";
import { PUZZLES } from "./puzzles";

const line = (text: string): Line => {
  const r = read(text);
  if (!r.ok) throw new Error(r.error);
  return r.line;
};
const answers = (text: string) =>
  byAnswer(allWays(line(text))).map((g) => `${g.answer}${"*".repeat(g.ways.length - 1)}`);

describe("reading", () => {
  it.each(["2 + 3 * 4 - 1", "2+3×4−1", "-3^2", "2 × -3", "(2 + 3) × 4", "4 - -2", "-(2 + 3)²"])("takes %s", (t) =>
    expect(read(t).ok).toBe(true),
  );
  it.each([
    "",
    "7",
    "2 +",
    "+ 2",
    "2 3",
    "(2 + 3",
    "2 + 3)",
    "()",
    "2(3)",
    "2^5",
    "2^",
    "2^2^2",
    "--3",
    "x + 1",
    "2.5 + 1",
  ])("refuses %j", (t) => expect(read(t).ok).toBe(false));
  it("refuses what's too long or too big", () => {
    expect(read("1+1+1+1+1+1").ok).toBe(false);
    expect(read("100 + 1").ok).toBe(false);
    expect(read("99 × 99 × 99^3").ok).toBe(false);
  });
});

describe("how many answers", () => {
  // Worked out by hand. A star is another way to the same answer.
  it.each([
    ["2 + 3 × 4 − 1", ["11", "13*", "15", "19"]],
    ["10 − 5 − 2", ["3", "7"]],
    ["2 × 3 + 4 × 5", ["26", "46", "50", "70*"]],
    ["1 + 2 + 3 + 4", ["10****"]],
    ["2 × 3²", ["18", "36"]],
    ["−3²", ["−9", "9"]],
    ["(2 + 3) × 4", ["20"]],
    ["8 ÷ 4 ÷ 2", ["1", "4"]],
    ["1 + 2 ÷ 4", ["3/4", "3/2"]],
  ])("%s", (text, want) => expect(answers(text)).toEqual(want));

  it("groups 2, 3, 4 and 5 numbers in 1, 2, 5 and 14 ways", () =>
    expect(["1+2", "1+2+3", "1+2+3+4", "1+2+3+4+5"].map((t) => allWays(line(t)).length)).toEqual([1, 2, 5, 14]));

  it("leaves out dividing by zero", () => {
    expect(answers("6 ÷ 3 − 3")).toEqual(["−1"]);
    const inside = tap(line("6 ÷ 3 − 3"), 3);
    expect(inside.ok && tap(inside.line, 1)).toEqual({ ok: false, why: "zero" });
  });

  it("can only use signs with numbers beside them", () => {
    expect(ready(line("2 × 3²"))).toEqual([1, 3]);
    expect(ready(line("3² + 1"))).toEqual([1]); // the power is in the way of the +
    expect(ready(line("2 × (3 + 4)"))).toEqual([4]);
  });
});

describe("the agreed order", () => {
  it.each([
    ["2 + 3 × 4 − 1", "13"],
    ["10 − 5 − 2", "3"],
    ["10 − 5 + 2", "7"],
    ["12 ÷ 2 × 3", "18"],
    ["2 + 3 × (4 + 5)", "29"],
    ["−3²", "−9"],
    ["(−3)²", "9"],
    ["2 × 3²", "18"],
    ["5 − 2 × −3", "11"],
    ["−2 + 3 × 2²", "10"],
  ])("%s is %s", (text, want) => expect(show(agreed(line(text))!.value)).toBe(want));

  it("allows any order that means the same", () => {
    const fine = (t: string) => ready(line(t)).filter((id) => keepsMeaning(line(t), id));
    expect(fine("2 + 3 + 4")).toEqual([1, 3]);
    expect(fine("2 × 3 + 4 × 5")).toEqual([1, 5]);
    expect(fine("10 − 5 − 2")).toEqual([1]);
    expect(fine("2 + 3 − 1")).toEqual([1, 3]);
    expect(fine("1 × 3²")).toEqual([3]); // 1 × 3 first also gives 9, but only by luck
    expect(fine("−3²")).toEqual([2]);
    expect(fine("−3 + 5")).toEqual([0]);
  });
});

describe("writing", () => {
  it("uses only the parentheses it needs, and always reads back as the same grouping", () => {
    expect(
      allWays(line("2 + 3 × 4 − 1"))
        .map((w) => write(w.tree))
        .sort(),
    ).toEqual(["(2 + 3) × (4 − 1)", "(2 + 3) × 4 − 1", "2 + (3 × 4 − 1)", "2 + 3 × (4 − 1)", "2 + 3 × 4 − 1"].sort());
    for (const text of [...PUZZLES, "−3² + 4 × 2", "2 × −3²", "1 − 2 − 3 − 4", "8 ÷ 4 ÷ 2"])
      for (const w of allWays(line(text))) {
        const again = agreed(line(write(w.tree)))!;
        expect(write(again.tree), text).toBe(write(w.tree));
        expect(again.value, write(w.tree)).toEqual(w.value);
      }
  });

  it("wraps a worked-out negative", () => {
    const t = tap(line("5 × 2 − 6"), 3);
    expect(t.ok && writeLine(t.line)).toBe("5 × (−4)");
  });
});

it("has puzzles that can be read, each in the way it's written", () => {
  for (const p of PUZZLES) expect(writeLine(line(p))).toBe(p);
});

it("sets challenges in Make one that can be met", () => {
  expect(answers("5 + 4 + 3 − 2")).toHaveLength(1);
  expect(answers("9 − 5 × 3 − 1")).toHaveLength(5);
  expect(answers("4 × 3 − 2 − 1")).toContain("0");
});
