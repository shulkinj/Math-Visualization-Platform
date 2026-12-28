import { describe, expect, it } from "vitest";
import { walkProblem } from "../../core/puzzles";
import { hintsFor } from "./hints";
import { isTrue, openLines, readPuzzle, sidesOf, solve, waysIn, writePuzzle, type Grid, type Sign } from "./logic";
import practice from "./practice";
import { CROSSED, CROSSED_ANSWER, NINE, OPENING, TWO_WAYS, WALK } from "./strings";
import { write } from "./write";

const KNOWN: Grid = {
  rows: [
    [4, 10, 14],
    [2, 6, 4],
  ],
  columns: [
    [7, 4, 11],
    [9, 16, 7],
  ],
};
const say = (grid: Grid, signs: string) => practice.check(grid, practice.parseResponse({ signs })!);
const list = (signs: string) => [...signs] as Sign[];

describe("a known puzzle", () => {
  it("has one answer: + and =, then = and −", () => {
    expect(solve(KNOWN).map((s) => s.join(""))).toEqual(["+==-"]);
    expect(say(KNOWN, "+==-")).toEqual({
      correct: true,
      skills: ["facts.equal-sign", "facts.add-subtract"],
      detail: "4 of 4 lines right",
    });
  });

  it("says what went wrong", () => {
    expect(say(KNOWN, "==+-").mistake).toBe("two-equal-signs");
    expect(say(KNOWN, "++=-").mistake).toBe("no-equal-sign");
    // Column 1 is fine, but 2 = 6 + 4 isn't, and nor is column 2.
    expect(say(KNOWN, "+==+")).toMatchObject({ correct: false, mistake: "crossing-line-is-wrong" });
    expect(say(KNOWN, "+==+").detail).toBe("2 of 4 lines right. Row 2: 2 = 6 + 4");
    // 2 − 6 = 4
    const backward = say(KNOWN, "=+-=");
    expect(backward.mistake).toBe("subtracted-backward");
    expect(backward.detail).toBe("0 of 4 lines right. Row 2: 2 − 6 = 4");
  });

  it("isn't fooled by signs or sizes the page can't send", () => {
    expect(say(KNOWN, "x==/").correct).toBe(false);
    expect(say(KNOWN, "+==-+==-+")).toEqual({ correct: false, skills: ["facts.equal-sign", "facts.add-subtract"] });
    for (const signs of ["", "+==", "+==-\n", "+==-+", "+==a", 4, null, ["+", "=", "=", "-"]])
      expect(practice.parseResponse({ signs }), JSON.stringify(signs)).toBeNull();
    for (const raw of [null, 3, "+==-", [], {}]) expect(practice.parseResponse(raw)).toBeNull();
  });
});

describe("lines", () => {
  it("work out each side from left to right", () => {
    expect(isTrue([4, 11, 5, 2], list("=--"))).toBe(true);
    expect(sidesOf([10, 3, 2, 11], list("+-="))!.map((s) => s.amount)).toEqual([11, 11]);
    expect(isTrue([2, 6, 3], list("/="))).toBe(false);
    expect(isTrue([-35, -5, 7], list("/="))).toBe(true);
  });
  it("need exactly one =", () => {
    expect(isTrue([5, 5, 5], list("=="))).toBe(false);
    expect(isTrue([5, 5, 5], list("+-"))).toBe(false);
  });
  it("are open when the first number is the other two added or multiplied", () => {
    const ways = (n: number[], signs: string) => waysIn(n, list(signs)).map((w) => write(n, w));
    expect(ways(TWO_WAYS, "+-=")).toEqual(["9 − 5 = 4", "9 = 5 + 4"]);
    expect(ways(OPENING, "+-=")).toEqual(["2 = 6 − 4"]);
    expect(ways([12, 3, 4], "+-x/=")).toEqual(["12 ÷ 3 = 4", "12 = 3 × 4"]);
  });
  it("are written with parentheses around a negative number after a sign", () => {
    expect(write([5, -3, 8], list("-="))).toBe("5 − (−3) = 8");
    expect(write([-2, -5, 3], list("=+"))).toBe("−2 = −5 + 3");
    expect(write([2, 6, 4])).toBe("2 ○ 6 ○ 4");
  });
});

it("level 1 has more than one pattern of signs", () => {
  const patterns = new Set<string>();
  for (let seed = 0; seed < 30; seed++)
    for (const grid of practice.generate({ seed, level: 1, count: 6 })) patterns.add(solve(grid)[0].join(""));
  expect(patterns.size).toBe(7);
});

describe("share links", () => {
  it("bring back the same puzzle, at every level", () => {
    for (const { id } of practice.levels)
      for (const grid of practice.generate({ seed: 3, level: id, count: 6 }))
        expect(readPuzzle(writePuzzle(grid))).toEqual(grid);
  });

  it("are refused when edited into something that doesn't work", () => {
    const text = writePuzzle(KNOWN);
    expect(text).toBe("+ 4,10,14/2,6,4/7,4,11/9,16,7");
    expect(readPuzzle(text)).toEqual(KNOWN);
    const broken = [
      "",
      "+",
      text.slice(2),
      text.replace("14", "15"),
      text.replace("14", "0"),
      text.replace("14", "-0"),
      text.replace("14", "140"),
      text.replace("14", "1.4"),
      text.replace("14", "14,1"),
      text.replace("/", ","),
      `${text}/1,2,3`,
      `${text}/1,2,3/1,2,3`,
      `${text}\n`,
      writePuzzle({ ...NINE, times: true }),
    ];
    for (const b of broken) expect(readPuzzle(b), b).toBeNull();
  });
});

describe("the questions", () => {
  it("are ready to ask", () => {
    for (const step of WALK) expect(walkProblem(step), step.prompt).toBeNull();
  });
  it("say what's true of their puzzles", () => {
    expect(solve(CROSSED).map((s) => s.join(""))).toEqual([CROSSED_ANSWER]);
    // Both rows have two answers, and neither column does.
    expect(openLines(CROSSED).map((l) => l.id)).toEqual([0, 1]);
    expect(solve(NINE)).toHaveLength(1);
  });
});

describe("hints", () => {
  const blank = [null, null, null, null];
  it("start with a line that has only one answer", () => {
    expect(hintsFor(CROSSED, blank)).toEqual([
      "Only one way of filling column 1 works. Can you find it?",
      "In column 1, = goes in the first circle.",
      "Column 1 is 3 = 9 − 6.",
    ]);
  });
  it("point to what's wrong first", () => {
    expect(hintsFor(KNOWN, ["=", "=", null, null])[0]).toBe("Row 1 has two = signs. Each line needs exactly one.");
    expect(hintsFor(KNOWN, ["+", "-", null, null])[0]).toBe("Row 1 has no = sign. Each line needs exactly one.");
    expect(hintsFor(KNOWN, [null, null, "=", "+"])[0]).toBe(
      "Look at row 2 again: 2 = 6 + 4. Are both sides the same amount?",
    );
    // 11 − 4 = 7 is true, but it doesn't fit the columns.
    expect(hintsFor(CROSSED, ["-", "=", null, null])[0]).toContain("Row 1 works, but it has another answer too.");
  });
  it("stop when it's done", () => {
    expect(hintsFor(KNOWN, list("+==-"))).toEqual([]);
  });
});
