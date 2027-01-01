import { describe, expect, it } from "vitest";
import { crossings, draw, fits, MOST_STEPS, spotsOn, type Step } from "../../core/constructions";
import examples, { badStep, isPlace, places, type Way } from "./practice.examples";
import practice, {
  flawIn,
  readProblem,
  startFor,
  writeProblem,
  type BuildProblem,
  type ReviewProblem,
  type RulerProblem,
} from "./practice";
import { placeOf } from "./tasks";
import { explain, stepSays } from "./say";
import { cornersOf, isBuilt, LEVELS, type BuiltTask } from "./work";

const make = (mode: string, seeds: number) =>
  [1, 2, 3, 4].flatMap((level) =>
    Array.from({ length: seeds }, (_, seed) => practice.generate({ seed, level, count: 6, mode })).flat(),
  );
const builds = make("solve", 12) as BuildProblem[];
const reviews = make("spot", 60) as ReviewProblem[];

const circle = (center: number, a: number, b: number): Step => ({ make: "circle", center, width: [a, b] });
const line = (a: number, b: number): Step => ({ make: "line", through: [a, b] });
const cross = (a: number, b: number, which: 0 | 1 | { not: number }): Step => ({ make: "cross", of: [a, b], which });
const send = (problem: RulerProblem, steps: Step[], answer: number | readonly number[], points = problem.points) =>
  practice.check(
    problem,
    practice.parseResponse(JSON.parse(JSON.stringify({ points, steps, answer: [answer].flat() })))!,
  );

/** A second way to do each task, unlike the first. */
const TASKS = LEVELS.flatMap((l) => l.rules.built.filter(isBuilt));
const ANOTHER: Record<BuiltTask, Way> = {
  equal: { steps: [circle(0, 0, 1), circle(1, 1, 0), cross(3, 4, 1)], answer: 5 },
  // Euclid's own way to copy a length, for a compass that closes when it's lifted.
  copy: {
    steps: [
      circle(0, 0, 2),
      circle(2, 0, 2),
      cross(6, 7, 1),
      line(8, 0),
      line(8, 2),
      circle(0, 0, 1),
      cross(9, 11, 1),
      circle(8, 8, 12),
      cross(10, 13, 1),
      circle(2, 2, 14),
      cross(5, 15, 1),
    ],
    answer: 16,
  },
  join: { steps: [circle(4, 0, 1), cross(8, 9, 1), circle(10, 2, 3), cross(8, 11, 1)], answer: 12 },
  // Three steps around the circle, without using the ray.
  double: {
    steps: [
      circle(1, 0, 1),
      circle(0, 0, 1),
      cross(3, 4, 0),
      circle(5, 0, 1),
      cross(3, 6, { not: 0 }),
      circle(7, 0, 1),
      cross(3, 8, { not: 5 }),
    ],
    answer: 9,
  },
  triple: { steps: [circle(1, 0, 1), cross(2, 3, 1), circle(4, 0, 1), cross(2, 5, 1)], answer: 6 },
  triangle: { steps: [circle(0, 2, 3), circle(1, 4, 5), cross(9, 10, 0)], answer: 11 },
  // Circles as wide as twice AB, which cross much farther out.
  middle: {
    steps: [
      line(0, 1),
      circle(1, 0, 1),
      cross(3, 4, 1),
      circle(0, 0, 5),
      circle(1, 0, 5),
      cross(6, 7, 0),
      cross(6, 7, 1),
      line(8, 9),
      cross(2, 10, 0),
    ],
    answer: 11,
  },
  // The middle first, and then two circles from the middle's side.
  quarter: {
    steps: [
      circle(1, 0, 1),
      circle(0, 0, 1),
      cross(3, 4, 1),
      cross(3, 4, 0),
      line(6, 5),
      cross(2, 7, 0),
      circle(8, 0, 8),
      circle(0, 0, 8),
      cross(9, 10, 1),
      cross(9, 10, 0),
      line(11, 12),
      cross(2, 13, 0),
    ],
    answer: 14,
  },
  // From C this time, with circles as wide as the two points are apart.
  "half-angle": {
    steps: [circle(0, 0, 2), cross(3, 5, 1), circle(2, 2, 6), circle(6, 2, 6), cross(7, 8, 0)],
    answer: 9,
  },
  // Circles as wide as twice AB again.
  fair: {
    steps: [
      line(0, 1),
      circle(1, 0, 1),
      cross(6, 7, 1),
      circle(0, 0, 8),
      circle(1, 0, 8),
      cross(9, 10, 0),
      cross(9, 10, 1),
      line(11, 12),
      cross(5, 13, 0),
    ],
    answer: 14,
  },
  // The corner of an equal-sided triangle on AB. A circle around it through A and B, and a line from B across it.
  upright: {
    steps: [circle(0, 0, 1), circle(1, 0, 1), cross(3, 4, 1), circle(5, 0, 5), line(1, 5), cross(6, 7, { not: 1 })],
    answer: 8,
  },
  // Both places on the line as far from C as A is, and then their middle.
  drop: {
    steps: [
      circle(2, 0, 2),
      cross(3, 4, { not: 0 }),
      circle(0, 0, 5),
      circle(5, 0, 5),
      cross(6, 7, 0),
      cross(6, 7, 1),
      line(8, 9),
      cross(3, 10, 0),
    ],
    answer: 11,
  },
  // As wide as AC this time.
  "copy-angle": {
    steps: [circle(0, 0, 2), cross(5, 8, 1), circle(3, 0, 2), cross(7, 10, 1), circle(11, 2, 9), cross(10, 12, 0)],
    answer: 13,
  },
  // Equal steps along a line from A through C, and back again from B.
  parallel: {
    steps: [
      line(0, 2),
      circle(2, 0, 2),
      cross(4, 5, 1),
      line(1, 6),
      circle(6, 1, 6),
      circle(1, 1, 6),
      cross(8, 9, 0),
      cross(8, 9, 1),
      line(10, 11),
      cross(7, 12, 0),
    ],
    answer: 13,
  },
  // All the way around, one corner after another.
  hexagon: {
    steps: [
      circle(1, 0, 1),
      cross(2, 3, 1),
      circle(4, 0, 1),
      cross(2, 5, { not: 1 }),
      circle(6, 0, 1),
      cross(2, 7, { not: 4 }),
      circle(8, 0, 1),
      cross(2, 9, { not: 6 }),
      circle(10, 0, 1),
      cross(2, 11, { not: 8 }),
    ],
    answer: [4, 6, 8, 10, 12],
  },
  // Two steps, and then the width from B to there.
  third: {
    steps: [
      circle(1, 0, 1),
      cross(2, 3, 0),
      circle(4, 0, 1),
      cross(2, 5, { not: 1 }),
      circle(1, 1, 6),
      cross(2, 7, { not: 6 }),
    ],
    answer: [8, 6],
  },
  // With only the compass and the line.
  square: {
    steps: [
      line(0, 1),
      cross(2, 3, { not: 1 }),
      circle(1, 1, 4),
      circle(4, 1, 4),
      cross(5, 6, 0),
      line(0, 7),
      cross(2, 8, 0),
      cross(2, 8, 1),
    ],
    answer: [9, 4, 10],
  },
  // The corner of a small square on A, B and the big square's next corner. Then the line from A through it.
  eighth: {
    steps: [
      line(0, 1),
      cross(2, 3, { not: 1 }),
      { make: "halve", between: [4, 1] },
      cross(2, 5, 1),
      circle(1, 0, 1),
      circle(6, 0, 1),
      cross(7, 8, { not: 0 }),
      line(0, 9),
      cross(2, 10, 1),
    ],
    answer: 11,
  },
};

describe("building", () => {
  it.each(TASKS)("%s: two different ways are right, wherever the points were dragged", (task) => {
    const problems = builds.filter((p) => p.task === task);
    expect(problems.length).toBeGreaterThan(5);
    for (const p of problems) {
      const usual = examples.solve(p) as { steps: Step[]; answer: number[] };
      for (const { steps, answer } of [ANOTHER[task], usual]) {
        const ids = [answer].flat();
        expect(fits(startFor(p), steps, ids)).toBe(true);
        expect(send(p, steps, answer), `${task} ${JSON.stringify(p.points)}`).toMatchObject({ correct: true });
        const moved = p.points.map(([x, y], i) => [x + 0.13 * i, y - 0.07 * i] as const);
        expect(send(p, steps, answer, moved)).toMatchObject({ correct: true });
        const figure = draw(startFor(p), steps);
        for (const id of ids) expect(isPlace(task, p.points, placeOf(figure, id)!)).toBe(true);
      }
    }
  });
  it("turns down a point that's right only in the picture", () => {
    for (const p of builds.filter((p) => cornersOf(p.task) === 1)) {
      const first = p.points.length + startFor(p).shapes.length;
      const at = places(p.task, p.points)[0];
      expect(send(p, [{ make: "free", at }], first)).toMatchObject({ correct: false, mistake: "by-eye" });
      // A circle as wide as to a point placed by eye.
      const steps = [{ make: "free", at } as const, circle(0, 0, first), cross(p.points.length, first + 1, 1)];
      if (p.task === "double" || p.task === "triple")
        expect(send(p, steps, first + 2)).toMatchObject({ correct: false, mistake: "by-eye" });
    }
  });
  it("never crowds what has to be tapped, going the usual way", () => {
    for (const p of builds) {
      const { steps } = examples.solve(p) as { steps: Step[] };
      const figure = draw(startFor(p), steps);
      const tapped = figure.flatMap((t) => (t?.kind === "point" ? [t.at] : []));
      const others = figure.flatMap((a, i) => figure.slice(i + 1).flatMap((b) => crossings(a, b)));
      for (const at of tapped)
        for (const x of [...tapped, ...others]) {
          const far = x ? Math.hypot(x[0] - at[0], x[1] - at[1]) : 1;
          if (far > 1e-6) expect(far, JSON.stringify(p)).toBeGreaterThan(0.49);
        }
    }
  });
  it("offers each place on the board only once, all the way along", () => {
    for (const p of builds) {
      const { steps } = examples.solve(p) as { steps: Step[] };
      for (let k = 1; k <= steps.length; k++) {
        const spots = spotsOn(startFor(p), steps.slice(0, k));
        for (const [i, { at }] of spots.entries())
          for (const other of spots.slice(i + 1))
            expect(Math.hypot(at[0] - other.at[0], at[1] - other.at[1]), JSON.stringify(p)).toBeGreaterThan(1e-3);
      }
    }
  });
  it("names the wrong width and the wrong center", () => {
    for (const p of builds.filter((p) => p.task === "triangle")) {
      const both = (a: Step, b: Step) => send(p, [a, b, cross(9, 10, 1)], 11);
      // When these circles don't cross there's no point to send.
      const made = (a: Step, b: Step) => draw(startFor(p), [a, b, cross(9, 10, 1)])[11] !== null;
      const [width, center] = [
        [circle(0, 2, 3), circle(1, 2, 3)],
        [circle(0, 2, 3), circle(4, 4, 5)],
      ];
      if (made(width[0], width[1]))
        expect(both(width[0], width[1])).toMatchObject({ correct: false, mistake: "changed-width" });
      if (made(center[0], center[1]))
        expect(both(center[0], center[1])).toMatchObject({ correct: false, mistake: "wrong-center" });
    }
  });
  it("turns down the angle that's left over and three points in a row, and takes a parallel line on either side", () => {
    for (const p of builds.filter((p) => p.task === "copy-angle")) {
      // The line on past D makes the angle that's left over, not the one asked for.
      const { steps, answer } = examples.solve(p) as { steps: Step[]; answer: number[] };
      const back = [...steps, line(3, answer[0]), cross(answer[0] + 1, 10, 0)];
      const [there, here] = [placeOf(draw(startFor(p), back), 15)!, placeOf(draw(startFor(p), back), 13)!];
      expect(Math.hypot(there[0] - here[0], there[1] - here[1])).toBeGreaterThan(1);
      expect(send(p, back, 15)).toMatchObject({ correct: false });
    }
    for (const p of builds.filter((p) => p.task === "parallel")) {
      const [a, b] = p.points;
      const inRow = [a, b, [2 * b[0] - a[0], 2 * b[1] - a[1]] as const];
      for (const answer of [0, 1]) expect(send(p, [], answer, inRow)).toMatchObject({ correct: false });
      // With C across the line from where it began, the same steps still work, done for that figure.
      const [u, v] = [b[0] - a[0], b[1] - a[1]];
      const off = (u * (p.points[2][1] - a[1]) - v * (p.points[2][0] - a[0])) / (u * u + v * v);
      const across = [a, b, [p.points[2][0] + 2 * off * v, p.points[2][1] - 2 * off * u] as const];
      const right = examples.solve({ ...p, points: across }) as { steps: Step[]; answer: number[] };
      expect(send(p, right.steps, right.answer[0], across)).toMatchObject({ correct: true });
    }
  });
  it("takes a shape's corners in any order, and only all of them", () => {
    for (const p of builds.filter((p) => ["hexagon", "third", "square"].includes(p.task))) {
      const { steps, answer } = examples.solve(p) as { steps: Step[]; answer: number[] };
      expect(send(p, steps, answer.toReversed())).toMatchObject({ correct: true });
      for (const wrong of [
        answer.slice(1),
        [...answer, 1],
        [...answer, answer[0]],
        answer.with(0, 1),
        answer.with(0, 0),
      ])
        expect(send(p, steps, wrong)).toMatchObject({ correct: false });
      // One corner counted twice isn't two corners.
      expect(send(p, steps, answer.with(0, answer[1]))).toMatchObject({ correct: false });
    }
  });
  it("takes the tools that do several steps at once only where they're offered", () => {
    const halve: Step = { make: "halve", between: [0, 1] };
    const [middle] = builds.filter((p) => p.task === "middle");
    expect(send(middle, [halve, cross(2, 3, 0)], 4)).toMatchObject({ correct: false });
    const [angle] = builds.filter((p) => p.task === "half-angle");
    const split: Step = { make: "split", corner: 0, sides: [1, 2] };
    expect(send(angle, [split, circle(0, 0, 1), cross(5, 6, 1)], 7)).toMatchObject({ correct: false });
  });
  it("refuses junk, and answers quickly however long the construction is", () => {
    const [p] = builds;
    for (const raw of [null, 4, {}, { points: [], steps: [] }, { points: [[0, "1"]], steps: [], answer: [0] }])
      expect(practice.parseResponse(raw)).toBeNull();
    expect(send(p, [], 0, [])).toMatchObject({ correct: false });
    expect(send(p, [circle(40, 0, 1)], 3)).toMatchObject({ correct: false });
    // The two given points in one place, which would make every length equal.
    expect(
      send(
        p,
        [],
        0,
        p.points.map(() => [0, 0] as const),
      ),
    ).toMatchObject({ correct: false });
    const equal = builds.find((b) => b.task === "equal")!;
    const busy: Step[] = [circle(0, 0, 1), circle(1, 0, 1), cross(3, 4, 1)];
    for (let id = 6; busy.length < MOST_STEPS - 1; id += 2)
      busy.push(circle(id - 1, 0, 1), cross(id - 2, id, { not: busy.length > 4 ? id - 3 : 0 }));
    const began = performance.now();
    send(equal, busy, 3 + busy.length - 1);
    expect(performance.now() - began).toBeLessThan(1500);
  });
});

describe("a classmate's construction", () => {
  it("has one bad step, the same one however it's found", () => {
    for (const p of reviews) {
      const { step, slip, instead } = flawIn(p);
      expect({ step, reason: slip }, JSON.stringify(p)).toEqual(badStep(p));
      expect(instead === null).toBe(slip === "by-eye");
      expect(p.reasons).toContain(slip);
    }
  });
  it("shares out where the mistake is, and which kind, so guessing doesn't pay", () => {
    const most = (keys: unknown[]) => Math.max(...keys.map((k) => keys.filter((x) => x === k).length)) / keys.length;
    expect(most(reviews.map((p) => flawIn(p).step))).toBeLessThan(0.45);
    expect(most(reviews.map((p) => flawIn(p).slip))).toBeLessThan(0.3);
    for (const task of new Set(reviews.map((p) => p.task)))
      expect(most(reviews.filter((p) => p.task === task).map((p) => flawIn(p).slip))).toBeLessThan(0.4);
  });
});

describe("the words for a classmate's construction", () => {
  it("name every step, and explain every mistake with the letters in the picture", () => {
    for (const p of reviews) {
      const says = stepSays(p);
      const { why, fix } = explain(p);
      expect(says).toHaveLength(p.steps.length);
      expect(new Set(says).size, says.join("\n")).toBe(says.length);
      for (const text of [...says, why, fix]) {
        expect(text).toMatch(/^[A-Z].*\.$/s);
        expect(text).not.toMatch(/undefined|NaN|\?/);
      }
    }
  });
  it("say a level 2 crossing is away from A, or across AB, only when it is", () => {
    for (const p of reviews.filter((p) => ["middle-by", "fair-by", "half-angle"].includes(p.task))) {
      const [a, b] = p.points;
      const first = p.points.length + startFor(p).shapes.length;
      const at = (i: number) => placeOf(draw(startFor(p), p.steps), first + i)!;
      const side = (q: readonly number[]) => Math.sign((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]));
      for (const [i, said] of stepSays(p).entries()) {
        if (said.includes("away from A")) expect(Math.hypot(at(i)[0] - a[0], at(i)[1] - a[1])).toBeGreaterThan(0.5);
        if (said.includes("on the other side of AB")) expect(side(at(i))).toBe(-side(at(1)));
      }
    }
  });
});

describe("the words for level 3", () => {
  const level3 = reviews.filter((p) => ["upright-by", "copy-angle", "parallel-by"].includes(p.task));
  const made = (p: ReviewProblem) => {
    const figure = draw(startFor(p), p.steps);
    const first = p.points.length + startFor(p).shapes.length;
    return (i: number) => placeOf(figure, first + i)!;
  };
  const along = (from: readonly number[], to: readonly number[], at: readonly number[]) =>
    (to[0] - from[0]) * (at[0] - from[0]) + (to[1] - from[1]) * (at[1] - from[1]);
  it("say where a point is only when it's there", () => {
    let count = 0;
    for (const p of level3) {
      const [a, b, , d, e] = p.points;
      const at = made(p);
      for (const [i, said] of stepSays(p).entries()) {
        if (said.includes("on the other side of A from B")) expect(along(a, b, at(i))).toBeLessThan(0);
        else if (said.includes(", past E")) expect(along(e, d, at(i))).toBeLessThan(0);
        else if (said.includes("away from A"))
          expect(Math.hypot(at(i)[0] - a[0], at(i)[1] - a[1])).toBeGreaterThan(0.5);
        else continue;
        count++;
      }
    }
    expect(count).toBeGreaterThan(100);
  });
  it("say the right crossing is across BC from A, when that's the advice", () => {
    for (const p of level3.filter((p) => p.task === "parallel-by" && flawIn(p).slip === "wrong-crossing")) {
      const [a, b, c] = p.points;
      const left = (q: readonly number[]) => Math.sign((c[0] - b[0]) * (q[1] - b[1]) - (c[1] - b[1]) * (q[0] - b[0]));
      expect(left([b[0] + c[0] - a[0], b[1] + c[1] - a[1]])).toBe(-left(a));
      expect(explain(p).fix).toContain("on the other side of line BC from A");
    }
  });
});

describe("the words for level 4", () => {
  it("only say a place isn't another corner when it could have been", () => {
    let count = 0;
    for (const p of reviews.filter((p) => p.task === "third" || p.task === "square-by")) {
      const figure = draw(startFor(p), p.steps);
      const says = stepSays(p);
      for (const [i, step] of p.steps.entries()) {
        if (step.make !== "cross" || typeof step.which !== "object" || !says[i].includes("the place that isn't"))
          continue;
        const known = placeOf(figure, step.which.not)!;
        const both = crossings(figure[step.of[0]], figure[step.of[1]]);
        expect(both.some((x) => x && Math.hypot(x[0] - known[0], x[1] - known[1]) < 1e-5)).toBe(true);
        count++;
      }
    }
    expect(count).toBeGreaterThan(50);
  });
});

describe("problems in share links", () => {
  it("come back the same", () => {
    for (const p of [...builds, ...reviews.slice(0, 60)]) expect(readProblem(writeProblem(p))).toEqual(p);
  });
  it("are refused once they've been changed", () => {
    const [p, r] = [builds[0], reviews.find((r) => flawIn(r).slip === "changed-width")!];
    const fixed = r.steps.with(flawIn(r).step, flawIn(r).instead!);
    for (const x of [
      { ...p, points: p.points.slice(1) },
      { ...p, points: p.points.map(() => [0, 0]) },
      { ...p, task: "toString" },
      { ...r, steps: fixed },
      { ...r, reasons: ["by-eye", "by-eye", "changed-width"] },
      { ...r, reasons: ["by-eye", "wrong-center", "wrong-crossing"] },
      { ...r, kind: "other" },
    ])
      expect(readProblem(JSON.stringify(x))).toBeNull();
    expect(readProblem("{")).toBeNull();
    expect(readProblem("null")).toBeNull();
  });
});
