import { describe, expect, it } from "vitest";
import { type BoardMap, falls, floorOf, isDocked, roll, standing, TRANSFORMS, transformMap } from "../board";
import { distances, placeId, shortest, solve } from "../solve";
import { problemsWith } from "./check";
import { MAPS, mapsFor } from "./index";

describe("the library", () => {
  it("has enough maps of each size, all different", () => {
    expect(mapsFor(2).length).toBeGreaterThanOrEqual(4);
    expect(mapsFor(4).length).toBeGreaterThanOrEqual(4);
    expect(new Set(MAPS.map((m) => m.id)).size).toBe(MAPS.length);
    expect(new Set(MAPS.map((m) => m.rows.join())).size).toBe(MAPS.length);
  });

  it.each(MAPS.map((m) => [m.id, m] as const))("%s is fair and worth playing", (_, map) => {
    expect(problemsWith(map)).toEqual([]);
    const tiles = floorOf(map).length;
    const want = map.slots.length === 2 ? 40 : 80;
    expect(Math.abs(tiles - want)).toBeLessThanOrEqual(4);
    const { dstar } = solve(map, 0)!;
    // Turned or flipped, it's just as good.
    for (let t = 1; t < TRANSFORMS; t++) expect(map.slots.map((_, i) => solve(transformMap(map, t), i)!.dstar)).toEqual(map.slots.map(() => dstar)); // prettier-ignore
  });
});

describe("the solver", () => {
  const strip = (rows: string[], goal: { x: number; y: number }): BoardMap => ({ id: "t", rows, slots: [{ start: { x: 0, y: 0 }, goal }] }); // prettier-ignore

  it("finds the hand-checked shortest path", () => {
    // Along a strip, two rolls go three cells: over, then up.
    expect(solve(strip(["......."], { x: 6, y: 0 }), 0)).toEqual({ dstar: 4, path: ["east", "east", "east", "east"] });
    // One cell over takes three: lie down going north, roll sideways, and stand up going south.
    expect(solve(strip(["...", "...", "..."], { x: 1, y: 0 }), 0)).toEqual({
      dstar: 3,
      path: ["north", "east", "south"],
    });
  });

  it("knows when there's no way", () => {
    expect(solve(strip(["..."], { x: 1, y: 0 }), 0)).toBeNull();
    // It would have to stand on a fragile tile halfway.
    expect(solve(strip(["...~..."], { x: 6, y: 0 }), 0)).toBeNull();
  });

  it("agrees with the distances the bots use, and its path really docks", () => {
    for (const map of MAPS) {
      const { path, dstar } = solve(map, 1)!;
      const far = distances(map, map.slots[1].goal);
      let at = standing(map.slots[1].start);
      path.forEach((d, i) => {
        expect(far.get(placeId(at, map.rows[0].length))).toBe(dstar - i);
        at = roll(at, d);
        expect(falls(map, at)).toBe(false);
      });
      expect(isDocked(at, map.slots[1].goal)).toBe(true);
      expect(shortest(map, at, map.slots[1].goal)).toEqual({ dstar: 0, path: [] });
    }
  });
});

describe("the validator turns away a map that", () => {
  const good = mapsFor(2)[0];
  const without = (cells: [number, number][], tile = "#"): BoardMap => ({
    ...good,
    rows: good.rows.map((r, i) => [...r].map((c, x) => (cells.some(([a, b]) => a === x && b === good.rows.length - 1 - i) ? tile : c)).join("")), // prettier-ignore
  });
  it("isn't symmetric", () => {
    const { x, y } = floorOf(good).find((c) => !c.fragile && good.slots.every((s) => (s.start.x !== c.x || s.start.y !== c.y) && (s.goal.x !== c.x || s.goal.y !== c.y)))!; // prettier-ignore
    expect(problemsWith(without([[x, y]])).join()).toContain("Turning it changes the floor");
  });
  it("starts someone on a fragile tile", () => {
    const { start } = good.slots[0];
    expect(problemsWith(without([[start.x, start.y]], "~")).join()).toContain("isn't plain floor");
  });
  it("swaps two players' goals for shorter ways", () => {
    const [a, b] = good.slots;
    const odd = { ...good, slots: [{ ...a, goal: { x: a.start.x, y: a.start.y } }, b] };
    expect(problemsWith(odd)).toEqual(expect.arrayContaining([expect.stringContaining("Some paths are shorter")]));
  });
});
