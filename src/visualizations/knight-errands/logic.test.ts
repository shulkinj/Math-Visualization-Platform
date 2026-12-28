import { describe, expect, it } from "vitest";
import { walkProblem } from "../../core/puzzles";
import { hintsFor } from "./hints";
import {
  badStep,
  colorsIn,
  endsIn,
  explore,
  isJoined,
  isMove,
  readPuzzle,
  whyNot,
  writePuzzle,
  type Errands,
} from "./logic";
import practice from "./practice";
import { OPENING, reasonWhy, WALK } from "./strings";

const at = (size: number, ...places: [row: number, col: number][]) => places.map(([r, c]) => r * size + c);
const board = (
  size: number,
  knight: [number, number],
  circles: [number, number][],
  last?: [number, number],
): Errands => ({
  size,
  knight: at(size, knight)[0],
  circles: at(size, ...circles).sort((a, b) => a - b),
  ...(last && { last: at(size, last)[0] }),
});
const FIVE = board(
  4,
  [2, 3],
  [
    [0, 1],
    [1, 0],
    [2, 2],
    [3, 1],
    [1, 3],
  ],
  [1, 3],
);
const EIGHT = board(
  5,
  [4, 2],
  [
    [1, 1],
    [1, 3],
    [2, 1],
    [2, 2],
    [2, 3],
    [3, 2],
    [3, 4],
    [4, 0],
  ],
);

describe("following routes", () => {
  it("finds the only route of two known puzzles", () => {
    expect(explore(FIVE).routes).toEqual([at(4, [3, 1], [1, 0], [2, 2], [0, 1], [1, 3])]);
    expect(explore(EIGHT)).toEqual({
      routes: [at(5, [2, 3], [1, 1], [3, 2], [4, 0], [2, 1], [1, 3], [3, 4], [2, 2])],
      deadEnds: 11,
    });
  });

  it("goes on from the middle, and never lands on the flag early", () => {
    const [route] = explore(EIGHT).routes;
    expect(explore(EIGHT, route.slice(0, 5)).routes).toEqual([route]);
    expect(explore(EIGHT, [route[1]]).routes).toEqual([]);
    expect(explore({ ...EIGHT, last: route[0] }).routes).toEqual([]);
  });

  it("knows a knight's move, and doesn't go around the edge", () => {
    expect([isMove(5, 0, 7), isMove(5, 0, 11), isMove(5, 0, 6), isMove(5, 4, 5), isMove(5, 3, 10)]).toEqual([
      true,
      true,
      false,
      false,
      false,
    ]);
    expect(badStep(FIVE, at(4, [3, 1], [1, 0]))).toBe(-1);
    expect(badStep(FIVE, at(4, [3, 1], [1, 3]))).toBe(1);
  });
});

describe("marking", () => {
  const say = (puzzle: Errands, response: unknown) => practice.check(puzzle, practice.parseResponse(response)!);
  const [route] = explore(EIGHT).routes;
  it("names the first thing that went wrong", () => {
    expect(say(EIGHT, { path: route })).toMatchObject({ correct: true, detail: "Numbered 8 of 8 circles" });
    expect(say(EIGHT, { path: [route[0], route[2]] })).toMatchObject({
      mistake: "made-a-move-knights-cannot",
      detail: "Numbered 2 of 8 circles. Step 2 isn't a knight's move",
    });
    expect(say(EIGHT, { path: route.slice(0, 7) }).mistake).toBe("left-a-circle-behind");
    expect(say(EIGHT, { cannot: true }).mistake).toBe("said-it-cannot-be-done");
    const broken = WALK.at(-1)!.board;
    expect(say(broken, { cannot: true })).toMatchObject({ correct: true });
    expect(say(broken, { path: [11] }).mistake).toBe("missed-that-it-cannot-be-done");
  });

  it("doesn't let the words after a wrong answer say whether it can be done", () => {
    const { mistakes } = practice;
    expect(mistakes["left-a-circle-behind"].student).toBe(mistakes["missed-that-it-cannot-be-done"].student);
  });

  it("refuses anything that isn't an answer", () => {
    const long = Array.from({ length: 13 }, (_, i) => i);
    for (const raw of [
      { path: [] },
      { path: [25] },
      { path: [-1] },
      { path: long },
      { cannot: false },
      { cannot: true, path: [1] },
    ])
      expect(practice.parseResponse(raw), JSON.stringify(raw)).toBeNull();
    expect(say(EIGHT, { path: [0, 1] }).correct).toBe(false);
    expect(say(EIGHT, { path: [...route.slice(0, 7), route[0]] }).correct).toBe(false);
  });

  it("makes two of every six impossible at level 5, one for each reason", () => {
    for (let seed = 0; seed < 100; seed++) {
      const set = practice.generate({ seed, level: 5, count: 6 });
      const not = set.filter((p) => explore(p).routes.length === 0);
      expect(not.map(whyNot).sort()).toEqual(["colors", "ends"]);
      for (const p of not) expect(isJoined(p)).toBe(true);
    }
  });
});

describe("share links", () => {
  it("bring back the same puzzle, at every level", () => {
    for (const { id: level } of practice.levels)
      for (const p of practice.generate({ seed: 3, level, count: 20 }) as Errands[])
        expect(readPuzzle(writePuzzle(p))).toEqual(p);
  });

  it("aren't trusted", () => {
    const good = "5 22 6,8,11,12,13,17,19,20 -";
    expect(readPuzzle(good)).toEqual(EIGHT);
    // One that can't be done says it might not be, even if the link doesn't.
    expect(readPuzzle("5 22 6,8 -")).toMatchObject({ maybe: true });
    const bad = [
      "",
      "x",
      "6 22 6 -",
      "5 25 6 -",
      "5 22 6,6 -",
      "5 22 6,22 -",
      "5 22 6,8 9",
      "5 22  -",
      "4 1 16 -",
      `${good} ?x`,
    ];
    for (const text of [...bad, `5 22 ${Array.from({ length: 13 }, (_, i) => i)} -`])
      expect(readPuzzle(text), text).toBeNull();
  });
});

describe("the questions", () => {
  it("are ready to ask", () => {
    for (const step of WALK) expect(walkProblem(step), step.prompt).toBeNull();
  });

  it("say what's true of their boards", () => {
    const { routes, deadEnds } = explore(OPENING);
    expect(routes).toHaveLength(1);
    expect(deadEnds).toBeGreaterThan(0);
    const [flagged, , lines, , broken] = WALK.map((s) => s.board);
    expect(flagged).toEqual({ ...OPENING, last: routes[0].at(-1) });
    const near = (p: Errands, s: number, used: number[]) =>
      p.circles.filter((c) => !used.includes(c) && isMove(p.size, c, s));
    // Two ways to begin, and one circle each step back.
    expect(near(OPENING, OPENING.knight, [])).toHaveLength(2);
    const back = [...routes[0]].reverse();
    back.slice(0, 3).forEach((s, i) => expect(near(OPENING, s, back.slice(0, i))).toEqual([back[i + 1]]));

    expect(endsIn(lines)).toEqual([12]); // the middle square
    expect(explore(lines).routes[0].at(-1)).toBe(12);
    expect(colorsIn(lines)).toEqual([4, 4]);
    expect([colorsIn(broken), whyNot(broken), isJoined(broken)]).toEqual([[3, 5], "colors", true]);
    expect(explore(broken).routes).toEqual([]);
    expect(reasonWhy(broken)).toContain("needs 4 light circles and 4 dark ones. Here there are 3 light and 5 dark");
  });
});

describe("hints", () => {
  const [route] = explore(EIGHT).routes;
  it("point out a wrong step, then how far back to go, and end with the next circle", () => {
    expect(hintsFor(EIGHT, [route[0], route[2]])[0].text).toMatch(/step to 2/);
    const stuck = EIGHT.circles.find((c) => c !== route[0] && isMove(5, EIGHT.knight, c))!;
    expect(hintsFor(EIGHT, [stuck])[0].text).toMatch(/another first circle/);
    expect(hintsFor(EIGHT, []).at(-1)!.text).toBe("Number 1 is in row 3, column 4, counting from the top left.");
  });

  it("never say whether a level 5 puzzle can be done", () => {
    const works: Errands = { ...EIGHT, maybe: true };
    expect(hintsFor(works, [])).toEqual(hintsFor(WALK.at(-1)!.board, []));
  });
});
