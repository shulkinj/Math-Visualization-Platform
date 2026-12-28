import { describe, expect, it } from "vitest";
import {
  type Box,
  cellsUnder,
  cellToWorld,
  type Direction,
  DIRECTIONS,
  hingeToward,
  lowestPoint,
  mulberry32,
  rollAboutEdge,
  rollBox,
  standingBox,
  STEP,
  type Vec3,
  worldToCell,
} from "./index";

const close = (a: readonly number[], b: readonly number[]) =>
  a.forEach((n, i) => expect(Math.abs(n - b[i]), `${a} is not ${b}`).toBeLessThan(1e-9));

/** Rolls with the raw function, checking the floor all the way. */
function roll(box: Box, d: Direction): Box {
  const { pivot, axis } = hingeToward(box, d);
  for (let i = 0; i <= 60; i++) {
    const pose = rollAboutEdge(box, pivot, axis, (Math.PI / 2) * (i / 60));
    expect(Math.abs(lowestPoint({ ...pose, size: box.size }))).toBeLessThan(1e-9);
  }
  return { ...rollAboutEdge(box, pivot, axis, Math.PI / 2), size: box.size };
}

describe("rolling a 1×1×2 block", () => {
  const start = standingBox({ x: 0, y: 0 });

  it("stands with its center at height 1", () => close(start.center, [0, 1, 0]));

  it("rolls east about x = 0.5 to lie on cells 1 and 2, then about x = 2.5 to stand on 3", () => {
    const hinge = hingeToward(start, "east");
    close(hinge.pivot, [0.5, 0, 0]);
    const lying = roll(start, "east");
    close(lying.center, [1.5, 0.5, 0]);
    expect(cellsUnder(lying)).toEqual([{ x: 1, y: 0 }, { x: 2, y: 0 }]); // prettier-ignore
    expect(hingeToward(lying, "east").pivot[0]).toBeCloseTo(2.5, 9);
    const standing = roll(lying, "east");
    close(standing.center, [3, 1, 0]);
    expect(cellsUnder(standing)).toEqual([{ x: 3, y: 0 }]);
  });

  it("rolls sideways while lying, one cell along and no higher", () => {
    const lying = roll(start, "east");
    const north = roll(lying, "north");
    close(north.center, [1.5, 0.5, -1]);
    expect(cellsUnder(north)).toEqual([{ x: 1, y: 1 }, { x: 2, y: 1 }]); // prettier-ignore
    close(roll(lying, "south").center, [1.5, 0.5, 1]);
  });

  it("matches the game's directions, whichever way it goes", () => {
    for (const d of DIRECTIONS) {
      const { x, y } = STEP[d];
      close(roll(start, d).center, cellToWorld({ x: 1.5 * x, y: 1.5 * y }, 0.5));
    }
  });

  it("comes back exactly after a long walk, and never leaves the grid", () => {
    const rand = mulberry32(3);
    const walk = Array.from({ length: 2000 }, () => DIRECTIONS[Math.floor(rand() * 4)]);
    let box = start;
    for (const d of walk) {
      box = rollBox(box, d);
      expect(lowestPoint(box)).toBeCloseTo(0, 12);
      expect([1, 2]).toContain(cellsUnder(box).length);
    }
    for (const d of walk.reverse()) box = rollBox(box, DIRECTIONS[(DIRECTIONS.indexOf(d) + 2) % 4]);
    expect(box.center).toEqual(start.center);
  });

  it("works for other shapes", () => {
    const size: Vec3 = [1, 1, 1];
    close(roll(standingBox({ x: 2, y: 3 }, size), "north").center, [2, 0.5, -4]);
    close(roll({ ...standingBox({ x: 0, y: 0 }, [1, 3, 1]) }, "west").center, [-2, 0.5, 0]);
  });
});

it("maps the game's grid to the world and back", () => {
  expect(cellToWorld({ x: 2, y: 5 })).toEqual([2, 0, -5]);
  expect(worldToCell([2.4, 0, -4.6])).toEqual({ x: 2, y: 5 });
  expect(cellToWorld({ x: 0, y: 0 })).toEqual([0, 0, 0]);
});
