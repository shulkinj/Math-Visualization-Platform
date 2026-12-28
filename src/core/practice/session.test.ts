import { expect, it } from "vitest";
import {
  isFinished,
  isOver,
  mistakesIn,
  nextProblem,
  outcomeAt,
  recordAttempt,
  startSet,
  takeHint,
  tookLongWay,
} from "./session";
import { SKILLS, standardsFor, type Skill, type SkillId } from "./skills";
import type { Checked } from "./types";

const right: Checked = { correct: true, skills: [] };
const wrong: Checked = { correct: false, skills: [], mistake: "sign-error" };

it("tells first-time answers from later ones, hints and misses", () => {
  let s = startSet(4, null);
  s = nextProblem(recordAttempt(s, 0, "a", right));
  s = recordAttempt(s, 1, "b", wrong);
  expect(outcomeAt(s, 1)).toBe("open");
  expect(nextProblem(s)).toBe(s);
  s = nextProblem(recordAttempt(s, 1, "c", right));
  s = nextProblem(recordAttempt(takeHint(s), 2, "d", right));
  expect([0, 1, 2, 3].map((i) => outcomeAt(s, i))).toEqual(["first", "later", "later", "open"]);
  expect(s.attempts.map((a) => [a.tryNumber, a.hints])).toEqual([
    [1, 0],
    [1, 0],
    [2, 0],
    [1, 1],
  ]);

  const once = recordAttempt(startSet(1, 1), 0, "a", wrong);
  expect(outcomeAt(once, 0)).toBe("missed");
  expect(isFinished(nextProblem(once))).toBe(true);
});

it("counts nothing after a problem is over, or for a different problem", () => {
  const s = recordAttempt(startSet(2, 1), 0, "a", wrong);
  expect(isOver(s, 0)).toBe(true);
  expect(recordAttempt(s, 0, "a", right)).toBe(s);
  expect(recordAttempt(s, 1, "a", right)).toBe(s);
  expect(takeHint(s)).toBe(s);
});

it("counts a long way as right, and lets a shorter one replace it", () => {
  const long: Checked = { ...right, longWay: true };
  let s = recordAttempt(startSet(2, null), 0, "a", long);
  expect([outcomeAt(s, 0), isOver(s, 0), tookLongWay(s, 0)]).toEqual(["first", true, true]);
  // Looking for a shorter way can't make anything worse.
  expect(recordAttempt(s, 0, "b", wrong)).toBe(s);
  expect(recordAttempt(s, 0, "b", long)).toBe(s);
  s = recordAttempt(s, 0, "c", right);
  expect([outcomeAt(s, 0), tookLongWay(s, 0)]).toEqual(["first", false]);
  expect(recordAttempt(s, 0, "c", right)).toBe(s);
  // Nor is a wrong or unanswered problem a long way.
  s = recordAttempt(nextProblem(s), 1, "d", wrong);
  expect(tookLongWay(s, 1)).toBe(false);
});

it("counts a mistake once for each problem", () => {
  let s = startSet(2, null);
  for (const c of [wrong, wrong, right]) s = recordAttempt(s, 0, "", c);
  s = recordAttempt(nextProblem(s), 1, "", wrong);
  expect(mistakesIn(s)).toEqual([{ mistake: "sign-error", problems: 2 }]);
});

it("can be saved and picked up again", () => {
  const s = recordAttempt(takeHint(startSet(2, null)), 0, { n: 1 }, right);
  expect(JSON.parse(JSON.stringify(s))).toEqual(s);
});

it("has a skill catalogue without gaps or circles, each matched to standards or saying why not", () => {
  const depth = (id: string, above: string[] = []): number => {
    expect(above).not.toContain(id);
    expect(SKILLS).toHaveProperty([id]);
    return 1 + Math.max(0, ...SKILLS[id as SkillId].needs.map((n) => depth(n, [...above, id])));
  };
  for (const id of Object.keys(SKILLS) as SkillId[]) {
    expect(depth(id)).toBeGreaterThan(0);
    const { standards, noStandard }: Skill = SKILLS[id];
    // One or the other: a standard, or a sentence about why there isn't one.
    if (standards.length > 0) expect(noStandard, id).toBeUndefined();
    else expect(noStandard, `${id} needs a standard, or a reason in noStandard`).toMatch(/\w+ \w+ \w+/);
    // Michigan's own way of writing them: 8.EE.7b or A-REI.3.
    for (const code of standardsFor(id)) expect(code).toMatch(/^([K1-8]\.[A-Z]{1,3}|[ANFGS]-[A-Z]{1,3})\.\d+[a-d]?$/);
  }
});
