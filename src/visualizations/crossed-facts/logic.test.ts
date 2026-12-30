import { describe, expect, it } from "vitest";
import { squareAfter, walkProblem } from "../../core/puzzles";
import { hintsFor } from "./hints";
import { emptyOf, fillIn, isClear, readPuzzle, rowsOf, solve, startOf, writePuzzle, type Crossing } from "./logic";
import practice from "./practice";
import { CROSSED, CROSSED_ANSWER, WALK } from "./strings";
import { side } from "./write";

/** 5 + 7 = 12 and 12 − 7 = 5 across, 12 − 5 = 7 and 7 + 5 = 12 down. 5 and 12 show, and 12 is a total. */
const KNOWN: Crossing = {
  cols: 4,
  statements: [
    { at: 0, sign: "+" },
    { at: 9, sign: "-" },
    { at: 1, down: true, sign: "+" },
    { at: 2, down: true, sign: "-" },
  ],
  given: [5, null, 12, null, null, null, null, 5],
  tray: [5, 6, 7, 12, 17],
};
const RIGHT = [7, 5, 5, 12, 7];
const say = (grid: Crossing, numbers: number[]) => practice.check(grid, practice.parseResponse({ numbers })!);

describe("a known puzzle", () => {
  it("has a third number of 7, and one answer", () => {
    const answers = solve(KNOWN);
    expect(answers).toHaveLength(1);
    expect([...answers[0].parts].sort()).toEqual([5, 7]);
    expect(answers[0]).toMatchObject({ total: 12, filled: [5, 7, 12, 5, 5, 12, 7, 5] });
    expect(say(KNOWN, RIGHT)).toEqual({
      correct: true,
      skills: ["facts.families", "facts.add-subtract"],
      detail: "4 of 4 facts right",
    });
  });

  it("says what went wrong", () => {
    // 5 + 12 = 17
    expect(say(KNOWN, [17, 5, 5, 12, 17]).mistake).toBe("joined-to-find-a-part");
    expect(say(KNOWN, [7, 5, 5, 12, 6]).mistake).toBe("used-a-fourth-number");
    // 7 − 12 = 5 across the bottom
    const backward = say(KNOWN, [7, 5, 5, 7, 12]);
    expect(backward.mistake).toBe("took-away-backward");
    expect(backward.detail).toContain("Row 3: 7 − 12 = 5");
  });

  it("notices a fact that's there twice, and undoing when the total is missing", () => {
    // Both across: 14 − 8 = 6
    const { given, ...rest } = CROSSED;
    expect(given).toHaveLength(8);
    const open = { ...rest, given: [null, 8, 6, null, null, null, 14, null] };
    expect(say(open, [14, 14, 8, 6, 14]).mistake).toBe("wrote-a-fact-twice");
    expect(say(CROSSED, [2, 2, 6, 8, 2, 2]).mistake).toBe("undid-to-find-the-total");
  });

  it("isn't fooled by the wrong number of answers, or things that aren't numbers", () => {
    expect(say(KNOWN, RIGHT.slice(1)).correct).toBe(false);
    for (const numbers of [[], [1.5], ["7"], [null], [2000], Array(10).fill(1), new Array(3), "7", 7, null])
      expect(practice.parseResponse({ numbers }), JSON.stringify(numbers)).toBeNull();
    for (const raw of [null, 3, [], {}]) expect(practice.parseResponse(raw)).toBeNull();
  });
});

it("leaves out numbers that make other facts too", () => {
  expect(isClear([5, 7, 12], false)).toBe(true);
  expect(isClear([2, 4, 6], false)).toBe(false); // 4 − 2 = 2
  expect(isClear([-1, -2, -3], false)).toBe(false);
  expect(isClear([2, 4, 8], true)).toBe(false); // 2 × 2 = 4
  expect(isClear([3, 6, 18], true)).toBe(true); // 3 + 3 = 6 doesn't matter here
});

it("starts about a third of level 3's statements with their answers, and no others", () => {
  const share = (level: number) => {
    const all = Array.from({ length: 100 }, (_, seed) => practice.generate({ seed, level, count: 6 })).flat();
    return all.flatMap((g) => g.statements).filter((s) => s.first).length / (all.length * 4);
  };
  expect(share(3)).toBeGreaterThan(0.28);
  expect(share(3)).toBeLessThan(0.39);
  for (const level of [1, 2, 4, 5]) expect(share(level)).toBe(0);
});

describe("share links", () => {
  it("bring back the same puzzle, at every level", () => {
    for (const { id } of practice.levels)
      for (const grid of practice.generate({ seed: 3, level: id, count: 6 }))
        expect(readPuzzle(writePuzzle(grid))).toEqual(grid);
  });

  it("are refused when edited into something that doesn't work", () => {
    const text = writePuzzle(KNOWN);
    expect(text).toBe("4;0a+,9a-,1d+,2d-;5,?,12,?,?,?,?,5;5,6,7,12,17");
    expect(readPuzzle(text)).toEqual(KNOWN);
    const broken = [
      "",
      text.replace("4;", "3;"),
      text.replace("0a+", "1a+"),
      text.replace("0a+", "2a+"),
      text.replace("0a+", "99a+"),
      text.replace("0a+", "0a-"),
      text.replace("0a+", "0ax"),
      text.replace("9a-", "0a-"),
      text.replace("5;5,", "?;5,"), // then 12 − 5 and 12 − 7 can swap
      text.replace("5,?,12", "6,?,12"), // 6 is half of 12
      text.replace("5,?,12", "0,?,12"),
      text.replace("5,?,12", "-0,?,12"),
      text.replace("12,17", "12,12"),
      text.replace("6,7,", "6,8,"), // the tray needs 7
      text.replace("17", "9999"),
      `${text},3,4`,
      `${text}\n`,
    ];
    for (const b of broken) expect(readPuzzle(b), b).toBeNull();
  });
});

describe("the questions", () => {
  it("are ready to ask", () => {
    for (const step of WALK) expect(walkProblem(step), step.prompt).toBeNull();
  });
  it("have a puzzle with one answer", () => {
    const [answer] = solve(CROSSED);
    expect(solve(CROSSED)).toHaveLength(1);
    expect(answer.total).toBe(14);
    expect(answer.filled.filter((_, i) => CROSSED.given[i] === null)).toEqual(CROSSED_ANSWER);
  });
});

describe("hints", () => {
  it("ask which number is missing, then say it", () => {
    expect(hintsFor(KNOWN, startOf(KNOWN))).toEqual([
      "The signs show that 12 is the total, and 5 is one of its parts. How do you find the other part?",
      "The third number is 7.",
      "Row 1 is 5 + 7 = 12.",
    ]);
    expect(hintsFor(CROSSED, startOf(CROSSED))[0]).toMatch(/both parts\. How do you find the total\?$/);
  });
  it("point to what's wrong first, and stop when it's done", () => {
    expect(emptyOf(KNOWN)).toHaveLength(5);
    expect(hintsFor(KNOWN, fillIn(KNOWN, [6, 5, 5, 12, 7]))[0]).toBe("Look at row 1 again: 5 + 6 = 12. Is it true?");
    expect(hintsFor(KNOWN, fillIn(KNOWN, RIGHT))).toEqual([]);
  });
});

it("puts parentheses around a negative number after a sign", () => {
  expect(side(5, "-", -3)).toBe("5 − (−3)");
  expect(side(null, "+", 7)).toBe("□ + 7");
});

it("lets the arrow keys reach every empty square", () => {
  const keys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];
  for (const { id: level } of practice.levels)
    for (let seed = 0; seed < 100; seed++) {
      const [grid] = practice.generate({ seed, level, count: 1 });
      const empty = emptyOf(grid);
      const board = { cols: grid.cols, count: rowsOf(grid) * grid.cols, skip: (i: number) => !empty.includes(i) };
      const seen = new Set([empty[0]]);
      for (const at of seen) for (const key of keys) seen.add(squareAfter(at, key, board));
      expect(
        [...seen].sort((a, b) => a - b),
        `level ${level}, seed ${seed}`,
      ).toEqual(empty);
    }
});
