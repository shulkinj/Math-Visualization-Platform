import { describe, expect, it } from "vitest";
import { walkProblem } from "../../core/puzzles";
import { hintsFor } from "./hints";
import {
  EMPTY,
  factsIn,
  lastGroup,
  readPuzzle,
  rightGroups,
  solve,
  writePuzzle,
  type Draft,
  type Fact,
  type Sums,
} from "./logic";
import practice from "./practice";
import { APART, OPENING, SOLVED, WALK } from "./strings";
import { clickNumber } from "./useBoard";

const KNOWN: Sums = {
  groups: [
    [14, 4, 8, 6],
    [6, 7, 3, 1],
    [3, 9, 1, 10],
    [8, 17, 12, 5],
  ],
};
const [FACTS] = solve(KNOWN);
const say = (puzzle: Sums, facts: Fact[]) => practice.check(puzzle, practice.parseResponse({ facts })!);
const instead = (g: number, fact: Fact) => FACTS.map((f, i) => (i === g ? fact : f));
const madeIn = (numbers: readonly number[]) => factsIn(numbers).map(([made]) => numbers[made]);

describe("a known puzzle", () => {
  it("has one answer: 14, 7, 10 and 17, then 17 from 7 + 10", () => {
    expect(solve(KNOWN)).toHaveLength(1);
    expect(lastGroup(KNOWN, FACTS)).toEqual([14, 7, 10, 17]);
    expect(FACTS[4]).toEqual([3, 1, 2]);
    expect(say(KNOWN, FACTS)).toMatchObject({ correct: true, skills: ["facts.add-subtract"] });
    expect(say(KNOWN, FACTS).detail).toBe("4 of 4 groups right. Final answer 17");
  });

  it("takes the two parts in either order", () => {
    expect(
      say(
        KNOWN,
        FACTS.map(([made, a, b]) => [made, b, a]),
      ).correct,
    ).toBe(true);
  });

  it("says what went wrong, in the first group with a name for it", () => {
    // 8 = 14 + 6
    const swapped = say(KNOWN, instead(0, [2, 0, 3]));
    expect(swapped.mistake).toBe("chose-a-part-as-the-sum");
    expect(swapped.detail).toBe("3 of 4 groups right. Final answer 17. Group 1: 8 = 14 + 6");
    // 8 = 4 + 4
    expect(say(KNOWN, instead(0, [2, 1, 1])).mistake).toBe("used-a-number-twice");
    // 14 = 4 + 8
    expect(say(KNOWN, instead(0, [0, 1, 2]))).toMatchObject({ correct: false });
    expect(say(KNOWN, instead(0, [0, 1, 2])).mistake).toBeUndefined();
    expect(say(KNOWN, instead(4, [2, 1, 3])).detail).toContain("Last group: 10 = 7 + 17");
  });

  it("never blames the last group for a wrong number carried into it", () => {
    const facts = instead(0, [2, 0, 3]);
    expect(rightGroups(KNOWN, facts)).toEqual([false, true, true, true, false]);
  });
});

it("takes only the number that's made as the answer, whatever the order of the clicks", () => {
  for (const { id } of practice.levels)
    for (const puzzle of practice.generate({ seed: 5, level: id, count: 6 })) {
      const [facts] = solve(puzzle);
      const all = [...puzzle.groups, lastGroup(puzzle, facts) as number[]];
      all.forEach((numbers, g) => {
        const times = !!puzzle.times && g < 4;
        for (let i = 0; i < 64; i++) {
          const f: Fact = [i >> 4, (i >> 2) & 3, i & 3];
          const [c, a, b] = f.map((n) => numbers[n]);
          const ok = new Set(f).size === 3 && (times ? a * b : a + b) === c;
          expect(practice.check(puzzle, { facts: facts.map((x, k) => (k === g ? f : x)) }).correct).toBe(ok);
        }
      });
    }
});

it("notices a lost negative sign, and adding where the group hides a product", () => {
  const [below] = practice.generate({ seed: 1, level: 4, count: 1 });
  expect(practice.check(below, { facts: solve(below)[0] }).skills).toEqual(["int.add-subtract"]);
  const groups = [[8, 5, -3, 2], ...KNOWN.groups.slice(1)];
  // 5 + −3 taken for 8
  expect(say({ groups }, instead(0, [0, 1, 2])).mistake).toBe("lost-a-negative-sign");
  const products: Sums = { groups: [[2, 3, 5, 6], ...KNOWN.groups.slice(1)], times: true };
  expect(say(products, instead(0, [2, 0, 1])).mistake).toBe("added-instead-of-multiplying");
});

it("refuses anything that isn't an answer", () => {
  const five = (f: unknown) => ({ facts: [f, ...FACTS.slice(1)] });
  for (const raw of [
    null,
    3,
    [],
    {},
    { facts: FACTS.slice(1) },
    { facts: [...FACTS, FACTS[0]] },
    { facts: new Array(5) },
  ])
    expect(practice.parseResponse(raw), JSON.stringify(raw)).toBeNull();
  for (const f of [null, [0, 1], [0, 1, 2, 3], [0, 1, 4], [0, -1, 2], [0, 1, "2"], [0, null, 2], [0, 1.5, 2]])
    expect(practice.parseResponse(five(f)), JSON.stringify(f)).toBeNull();
});

describe("share links", () => {
  it("bring back the same puzzle, at every level", () => {
    for (const { id } of practice.levels)
      for (const puzzle of practice.generate({ seed: 3, level: id, count: 6 }))
        expect(readPuzzle(writePuzzle(puzzle))).toEqual(puzzle);
  });

  it("are refused when edited into something that doesn't work", () => {
    const text = writePuzzle(KNOWN);
    expect(readPuzzle(text)).toEqual(KNOWN);
    const broken = [
      "",
      "+",
      text.slice(2),
      text.replace("+", "x"),
      text.replace("14", "15"),
      text.replace("14", "0"),
      text.replace("14", "-0"),
      text.replace("14", "4"),
      text.replace("14", "1.4"),
      text.replace("14", "144"),
      text.replace("/", ","),
      `${text}/1,2,3,9`,
      `${text},2`,
      `${text}\n`,
    ];
    for (const b of broken) expect(readPuzzle(b), b).toBeNull();
  });
});

describe("clicking", () => {
  const click = (...places: number[]) => places.reduce<Draft>(clickNumber, EMPTY);
  it("fills the answer, then the two that make it", () => {
    expect(click(2)).toEqual([2, null, null]);
    expect(click(2, 0, 1)).toEqual([2, 0, 1]);
    expect(click(2, 0, 0)).toEqual([2, 0, 0]); // a mistake students can make
  });
  it("takes it all back when the answer is clicked again", () => {
    expect(click(2, 2)).toEqual(EMPTY);
    expect(click(2, 0, 2)).toEqual(EMPTY);
  });
});

describe("the questions", () => {
  it("are ready to ask", () => {
    for (const step of WALK) expect(walkProblem(step), step.prompt).toBeNull();
  });
  it("say what's true of their groups", () => {
    expect(madeIn(OPENING)).toEqual([12]);
    expect(madeIn(APART)).toEqual([25]);
    const away = (from: number) => APART.filter((n) => n !== from).map((n) => Math.abs(n - from));
    expect(away(25).filter((d) => APART.includes(d))).toEqual([8, 17]);
    expect(away(30).some((d) => APART.includes(d))).toBe(false);
    const [facts] = solve(SOLVED);
    expect(lastGroup(SOLVED, facts)).toEqual([14, 28, 9, 23]);
    expect(solve(SOLVED)).toHaveLength(1);
    expect(madeIn([14, 28, 9, 23])).toEqual([23]);
  });
});

describe("hints", () => {
  it("point to a wrong group first, then the first one that isn't done", () => {
    const blank = Array.from({ length: 5 }, () => EMPTY);
    expect(hintsFor(KNOWN, blank)).toHaveLength(3);
    expect(hintsFor(KNOWN, blank).at(-1)).toBe("In group 1, the answer is 14.");
    expect(hintsFor(KNOWN, instead(2, [3, 0, 1]))[0]).toBe("Look at group 3 again. What is 3 + 9?");
    expect(hintsFor(KNOWN, [...FACTS.slice(0, 4), EMPTY]).at(-1)).toBe("In the last group, the answer is 17.");
    expect(hintsFor(KNOWN, FACTS)).toEqual([]);
  });
});
