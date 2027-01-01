import { describe, expect, it } from "vitest";
import {
  alwaysHolds,
  covers,
  crossings,
  draw,
  fits,
  gap,
  givenCount,
  inkOf,
  keepsSide,
  letterOf,
  readSteps,
  sameLength,
  samePlace,
  slipIn,
  placeAt,
  spotsOn,
  turnTo,
  withArc,
  type Arc,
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

describe("part of a circle", () => {
  const arc = (center: number, a: number, b: number, arcs: Arc[]): Step => ({
    make: "circle",
    center,
    width: [a, b],
    arcs,
  });
  const crossingsOn = (steps: Step[]) => spotsOn(START, steps).filter((s) => s.kind === "crossing");

  it("joins what touches, and closes into a whole circle", () => {
    expect(withArc([], [0.9, 1.1])).toEqual([[expect.closeTo(0.9), expect.closeTo(1.1)]]);
    expect(withArc([[0.9, 1.1]], [0.05, 0.3])).toEqual([[expect.closeTo(0.9), expect.closeTo(1.3)]]);
    expect(withArc([[0.1, 0.2]], [0.5, 0.6])).toHaveLength(2);
    // One that bridges the two.
    expect(withArc(withArc([[0.1, 0.2]], [0.5, 0.6]), [0.15, 0.55])).toEqual([
      [expect.closeTo(0.1), expect.closeTo(0.6)],
    ]);
    expect(withArc([[0, 0.5]], [0.5, 1])).toBeUndefined();
    expect(withArc([[0.2, 0.3]], [-1, 0.1])).toBeUndefined();
    expect(withArc(undefined, [0, 0.1])).toBeUndefined();
  });
  it("covers only its own directions, across the start too", () => {
    expect([0.95, 0, 0.09].map((t) => covers([[0.9, 1.1]], t))).toEqual([true, true, true]);
    expect([0.2, 0.5, 0.8].map((t) => covers([[0.9, 1.1]], t))).toEqual([false, false, false]);
  });
  it("finds a direction, and the place that way", () => {
    for (const turn of [0, 0.1, 0.4, 0.77]) {
      const there = placeAt(
        [1, 2],
        [
          [0, 0],
          [1, 3],
        ],
        turn,
      );
      expect(gap(there, [1, 2])).toBeCloseTo(Math.sqrt(10));
      expect(
        turnTo(
          [1, 2],
          [
            [0, 0],
            [1, 3],
          ],
          there,
        ),
      ).toBeCloseTo(turn);
    }
  });
  it("shows only the crossings it reaches", () => {
    // The third corners are a sixth of a turn either way from the segment.
    expect(crossingsOn([circle(0, 0, 1), circle(1, 1, 0)])).toHaveLength(2);
    expect(crossingsOn([arc(0, 0, 1, [[0, 0.2]]), circle(1, 1, 0)]).map((s) => s.at[1] > 0)).toEqual([true]);
    expect(crossingsOn([arc(0, 0, 1, [[0, 0.2]]), arc(1, 1, 0, [[0, 0.2]])])).toHaveLength(0);
    expect(crossingsOn([arc(0, 0, 1, [[0, 0.1]]), circle(1, 1, 0)])).toHaveLength(0);
  });
  it("is checked like the whole circle", () => {
    const steps = [arc(0, 0, 1, [[0.1, 0.2]]), arc(1, 1, 0, [[0.8, 0.9]]), cross(3, 4, 1)];
    expect(right(steps, 5, triangle)).toEqual(all(true));
  });
  it("stretches to keep a point that slides past its end", () => {
    const steps = [arc(0, 0, 1, [[0.1, 0.2]]), circle(1, 1, 0), cross(3, 4, 1)];
    const ink = (s: Step[]) => inkOf(START, s, draw(START, s), 3);
    expect(ink(steps)).toEqual([[0.1, 0.2]]);
    expect(ink(steps.with(0, arc(0, 0, 1, [[0.3, 0.4]])))![0][0]).toBeCloseTo(1 / 6);
  });
  it("is read back as sent, and nonsense isn't", () => {
    const sent = [arc(0, 0, 1, [[0.9, 1.1]])];
    expect(readSteps(JSON.parse(JSON.stringify(sent)))).toEqual(sent);
    for (const arcs of [[], [[0.5, 0.2]], [[2, 3]], [[0, 5]], [[0]], "x", null, [["0", 1]]])
      expect(readSteps([{ ...sent[0], arcs }])).toBeNull();
  });
});

describe("a point that stays on its side of a line", () => {
  // C is close to the line through A and B, so moving the points would often carry it across.
  const low: Start = {
    points: [
      [0, 0],
      [4, 0],
      [1, 0.8],
    ],
    shapes: [{ make: "line", through: [0, 1], extent: "line" }],
  };
  const steps = [circle(2, 0, 1), circle(1, 0, 2), cross(4, 5, 1)];
  const fourth: Goal = (f, [id], size) => {
    const [a, b, c, p] = [0, 1, 2, id].map((n) => at(f, n));
    return samePlace(p, [b[0] + c[0] - a[0], b[1] + c[1] - a[1]], size);
  };
  it("lets a crossing on one side be the right one", () => {
    expect(alwaysHolds({ ...low, side: [0, 1, 2] }, steps, [6], fourth, 1)).toBe(true);
    expect(alwaysHolds({ ...low, side: [0, 1, 2] }, steps.with(2, cross(4, 5, 0)), [6], fourth, 1)).toBe(false);
    expect(alwaysHolds(low, steps, [6], fourth, 1)).toBe(false);
  });
  it("can be moved anywhere but across, or onto, the line", () => {
    const side = { ...low, side: [0, 1, 2] as const };
    const to = (c: XY) => keepsSide(side, low.points.with(2, c));
    expect([to([3, 2]), to([-5, 1]), to([1, 0]), to([1, -1])]).toEqual([true, true, false, false]);
  });
});

describe("lines that do several steps at once", () => {
  const corner: Start = {
    points: [
      [0, 0],
      [3, 0],
      [1, 2],
    ],
    shapes: [],
  };
  const halve: Step = { make: "halve", between: [1, 2] };
  const split: Step = { make: "split", corner: 0, sides: [1, 2] };
  const same = (one: Step, steps: Step[], id: number) => {
    const line = draw(corner, [one])[3];
    const thing = draw(corner, steps)[id];
    if (line?.kind !== "line" || thing?.kind !== "line") throw new Error("Not lines");
    for (const p of [line.a, line.b]) {
      const off = (thing.b[0] - thing.a[0]) * (p[1] - thing.a[1]) - (thing.b[1] - thing.a[1]) * (p[0] - thing.a[0]);
      expect(off).toBeCloseTo(0);
    }
  };
  it("are the same lines the compass makes", () => {
    same(halve, [circle(1, 1, 2), circle(2, 1, 2), cross(3, 4, 0), cross(3, 4, 1), line(5, 6)], 7);
    const sides = [line(0, 2), circle(0, 0, 1), cross(3, 4, 1)];
    same(split, [...sides, circle(1, 0, 1), circle(5, 0, 1), cross(6, 7, { not: 0 }), line(0, 8)], 9);
  });
  it("cut a flat angle into two right angles", () => {
    const flat = draw(
      {
        points: [
          [0, 0],
          [2, 0],
          [-3, 0],
        ],
        shapes: [],
      },
      [split],
    )[3];
    if (flat?.kind !== "line") throw new Error("Not a line");
    expect([flat.a, flat.b[0]]).toEqual([[0, 0], expect.closeTo(0)]);
  });
  it("are read back as sent, and nonsense isn't", () => {
    expect(readSteps(JSON.parse(JSON.stringify([halve, split])))).toEqual([halve, split]);
    for (const bad of [
      { make: "halve", between: [1, 1] },
      { make: "split", corner: 1, sides: [1, 2] },
      { make: "split", sides: [1, 2] },
    ])
      expect(readSteps([bad])).toBeNull();
    expect(fits(corner, [halve, { make: "halve", between: [1, 3] }])).toBe(false);
  });
});
