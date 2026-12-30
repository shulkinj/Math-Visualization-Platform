import { describe, expect, it } from "vitest";
import {
  alwaysHolds,
  crossings,
  draw,
  fits,
  gap,
  givenCount,
  letterOf,
  readSteps,
  sameLength,
  samePlace,
  slipIn,
  spotsOn,
  type Figure,
  type Goal,
  type Start,
  type Step,
  type XY,
} from ".";

const at = (f: Figure, id: number): XY => {
  const thing = f[id];
  if (thing?.kind !== "point") throw new Error(`${id} isn't a point`);
  return thing.at;
};
const circle = (center: number, a: number, b: number): Step => ({ make: "circle", center, width: [a, b] });
const line = (a: number, b: number): Step => ({ make: "line", through: [a, b] });
const cross = (a: number, b: number, which: 0 | 1 | { not: number }): Step => ({ make: "cross", of: [a, b], which });
const free = (x: number, y: number): Step => ({ make: "free", at: [x, y] });

const START: Start = {
  points: [
    [-2, 0],
    [2, 0],
  ],
  shapes: [{ make: "line", through: [0, 1], extent: "segment" }],
};
const triangle: Goal = (f, [id], size) =>
  f[id]?.kind === "point" &&
  [0, 1].every((end) => sameLength(gap(at(f, id), at(f, end)), gap(at(f, 0), at(f, 1)), size));
const middle: Goal = (f, [id], size) => {
  const [[x1, y1], [x2, y2]] = [at(f, 0), at(f, 1)];
  return f[id]?.kind === "point" && samePlace(at(f, id), [(x1 + x2) / 2, (y1 + y2) / 2], size);
};
const right = (steps: Step[], answer: number, goal: Goal, start = START) =>
  [1, 2, 3, 4, 5].map((seed) => alwaysHolds(start, steps, [answer], goal, seed));
const all = (x: boolean) => [x, x, x, x, x];

describe("an equal-sided triangle", () => {
  it("is right on either side of the segment", () => {
    for (const which of [0, 1] as const)
      expect(right([circle(0, 0, 1), circle(1, 0, 1), cross(3, 4, which)], 5, triangle)).toEqual(all(true));
  });
  it("is right with an extra circle nobody needed, even one that misses", () => {
    const steps = [free(-1.9, 3), circle(0, 0, 1), circle(3, 0, 3), circle(1, 1, 0), cross(4, 6, 0)];
    expect(right(steps, 7, triangle)).toEqual(all(true));
  });
  it("is right from circles as wide as twice the segment, cut back to size", () => {
    // Another way: walk the compass around one circle. The first stop is the third corner.
    expect(right([circle(0, 0, 1), circle(1, 1, 0), cross(4, 3, 1)], 5, triangle)).toEqual(all(true));
  });
  it("isn't right by eye, however good it looks", () => {
    expect(right([free(0, Math.sqrt(12))], 3, triangle)).toEqual(all(false));
    expect(slipIn(START, [free(0, Math.sqrt(12))], [3], triangle, 1)).toBe("by-eye");
    const onCircle: Step[] = [circle(0, 0, 1), { make: "on", of: 3, at: [0, Math.sqrt(12)] }];
    expect(right(onCircle, 4, triangle)).toEqual(all(false));
    expect(slipIn(START, onCircle, [4], triangle, 1)).toBe("by-eye");
  });
  it("knows a changed width and a wrong center", () => {
    const changed = [free(1.8, 0.2), circle(0, 0, 1), circle(1, 0, 3), cross(4, 5, 0)];
    expect(right(changed, 6, triangle)).toEqual(all(false));
    expect(slipIn(START, changed, [6], triangle, 1)).toBe("changed-width");
    const moved = [free(1.5, 1), circle(0, 0, 1), circle(3, 0, 1), cross(4, 5, 0)];
    expect(right(moved, 6, triangle)).toEqual(all(false));
    expect(slipIn(START, moved, [6], triangle, 1)).toBe("wrong-center");
  });
  it("isn't an end of the segment, or a shape", () => {
    expect(right([], 0, triangle)).toEqual(all(false));
    expect(right([circle(0, 0, 1)], 3, triangle)).toEqual(all(false));
  });
});

describe("a midpoint", () => {
  const halve = (one: Step, two: Step, more: Step[] = []): Step[] => {
    const n = 3 + more.length;
    return [...more, one, two, cross(n, n + 1, 0), cross(n, n + 1, 1), line(n + 2, n + 3), cross(2, n + 4, 0)];
  };
  it("is right with any width more than half", () => {
    expect(right(halve(circle(0, 0, 1), circle(1, 0, 1)), 8, middle)).toEqual(all(true));
    for (const x of [0.03, 0.6, 1.4])
      expect(right(halve(circle(0, 0, 3), circle(1, 0, 3), [free(x, 0.05)]), 9, middle)).toEqual(all(true));
  });
  it("isn't right with two widths, however close", () => {
    const steps = halve(circle(0, 0, 1), circle(1, 0, 3), [free(1.97, 0.02)]);
    expect(right(steps, 9, middle)).toEqual(all(false));
    expect(slipIn(START, steps, [9], middle, 1)).toBe("changed-width");
  });
});

describe("crossings", () => {
  it("keep their side as the figure turns", () => {
    const [low, high] = [cross(3, 4, 0), cross(3, 4, 1)];
    for (const b of [
      [2, 0],
      [-2, 4],
      [-6, 0],
      [-2, -4],
    ] as XY[]) {
      const f = draw({ ...START, points: [[-2, 0], b] }, [circle(0, 0, 1), circle(1, 0, 1), low, high]);
      const side = (id: number) => (b[0] + 2) * at(f, id)[1] - b[1] * (at(f, id)[0] + 2);
      expect(Math.sign(side(5))).toBe(-1);
      expect(Math.sign(side(6))).toBe(1);
    }
  });
  it("vanish when circles miss, and end where a segment does", () => {
    const f = (r2: number) => crossings({ kind: "circle", center: [0, 0], r2 }, { kind: "circle", center: [4, 0], r2 });
    expect(f(3.9)).toHaveLength(0);
    expect(f(4.1)).toHaveLength(2);
    const [near, far] = crossings(
      { kind: "line", a: [0, 0], b: [1, 0], extent: "segment" },
      { kind: "circle", center: [0, 0], r2: 0.25 },
    );
    expect(near).toBeNull();
    expect(far).toEqual([0.5, 0]);
  });
  it("become “the other one” when one is a point already", () => {
    // A line from A through B, and a circle around C that passes through A.
    const start: Start = { points: [...START.points, [0.5, 1.5]], shapes: [] };
    const steps = [line(0, 1), circle(2, 2, 0)];
    const spots = spotsOn(start, steps).filter((s) => s.kind === "crossing");
    expect(spots).toHaveLength(1);
    expect(spots[0].which).toEqual({ not: 0 });
  });
  it("aren't offered twice, or on top of a point", () => {
    const steps = [circle(0, 0, 1), circle(1, 0, 1), cross(3, 4, 0), cross(3, 4, 1)];
    expect(spotsOn(START, steps.slice(0, 2)).filter((s) => s.kind === "crossing")).toHaveLength(2);
    expect(spotsOn(START, steps).filter((s) => s.kind === "crossing")).toHaveLength(0);
    // A third circle from the new corner goes through both ends, so it adds only its two new crossings.
    expect(spotsOn(START, [...steps, circle(5, 0, 1)]).filter((s) => s.kind === "crossing")).toHaveLength(2);
  });
});

describe("steps from anyone", () => {
  it("survive being sent", () => {
    const steps = [
      free(0, 1),
      circle(0, 0, 3),
      { make: "on", of: 4, at: [1, 1] } as Step,
      line(0, 5),
      cross(4, 6, { not: 5 }),
    ];
    expect(readSteps(JSON.parse(JSON.stringify(steps)))).toEqual(steps);
    expect(fits(START, steps, [7])).toBe(true);
  });
  it("are refused when they aren't steps", () => {
    for (const bad of [
      null,
      {},
      [null],
      [{ make: "cube" }],
      [{ make: "free", at: [NaN, 0] }],
      [{ make: "free", at: [1e9, 0] }],
      [{ make: "line", through: [0, 0] }],
      [{ make: "circle", center: -1, width: [0, 1] }],
      [{ make: "cross", of: [0, 1], which: 2 }],
      Array(61).fill({ make: "free", at: [0, 0] }),
    ])
      expect(readSteps(bad), JSON.stringify(bad)?.slice(0, 60)).toBeNull();
  });
  it("don't fit when they use what isn't there yet, or the wrong kind of thing", () => {
    for (const steps of [
      [line(0, 3)],
      [line(0, 2)],
      [cross(0, 2, 0)],
      [circle(2, 0, 1)],
      [{ make: "on", of: 1, at: [0, 0] } as Step],
    ])
      expect(fits(START, steps)).toBe(false);
    expect(fits(START, [], [3])).toBe(false);
  });
  it("have letters in order", () => {
    const steps = [circle(0, 0, 1), free(0, 1)];
    expect([0, 1, givenCount(START) + 1].map((id) => letterOf(START, steps, id))).toEqual(["A", "B", "C"]);
  });
});
