import { describe, expect, it } from "vitest";
import { rollBox, standingBox, cellsUnder } from "../../core/engine3d";
import { shuffle, streamFor } from "../../core/math";
import { type Block, type BoardMap, type Direction, DIRECTIONS, falls, footprint, OPPOSITE, overlaps, roll, safeRolls, standing, transformMap } from "./board"; // prettier-ignore
import { type Mover, placeAfter, resolveTurn } from "./resolve";

const at = (x: number, y: number, orient: Block["orient"] = "stand"): Block => ({ x, y, orient });

describe("rolling", () => {
  it.each<[Block, Direction, Block]>([
    [at(5, 5), "east", at(6, 5, "lieX")],
    [at(5, 5), "west", at(3, 5, "lieX")],
    [at(5, 5), "north", at(5, 6, "lieY")],
    [at(5, 5), "south", at(5, 3, "lieY")],
    [at(5, 5, "lieX"), "east", at(7, 5)],
    [at(5, 5, "lieX"), "west", at(4, 5)],
    [at(5, 5, "lieX"), "north", at(5, 6, "lieX")],
    [at(5, 5, "lieX"), "south", at(5, 4, "lieX")],
    [at(5, 5, "lieY"), "north", at(5, 7)],
    [at(5, 5, "lieY"), "south", at(5, 4)],
    [at(5, 5, "lieY"), "east", at(6, 5, "lieY")],
    [at(5, 5, "lieY"), "west", at(4, 5, "lieY")],
  ])("%o rolled %s is %o", (from, d, to) => {
    expect(roll(from, d)).toEqual(to);
    expect(roll(to, OPPOSITE[d])).toEqual(from);
  });

  it("covers one cell standing and two lying down", () => {
    expect(footprint(at(2, 3))).toEqual([{ x: 2, y: 3 }]);
    expect(footprint(at(2, 3, "lieX"))).toEqual([{ x: 2, y: 3 }, { x: 3, y: 3 }]); // prettier-ignore
    expect(footprint(at(2, 3, "lieY"))).toEqual([{ x: 2, y: 3 }, { x: 2, y: 4 }]); // prettier-ignore
  });

  it("matches the box the 3D engine rolls", () => {
    const rng = streamFor("walk", 1);
    let block = standing({ x: 0, y: 0 });
    let box = standingBox({ x: 0, y: 0 });
    for (let i = 0; i < 300; i++) {
      const d = DIRECTIONS[Math.floor(rng() * 4)];
      block = roll(block, d);
      box = rollBox(box, d);
      expect(cellsUnder(box)).toEqual(footprint(block));
    }
  });
});

/** An open floor with room to move, with goals out of the way. */
const open = (over: Partial<BoardMap> = {}): BoardMap => ({
  id: "test",
  rows: Array<string>(12).fill("............"),
  slots: [0, 1, 2, 3].map((i) => ({ start: { x: i * 2, y: 11 }, goal: { x: i * 2 + 1, y: 11 } })),
  ...over,
});
const mover = (slot: number, block: Block | null, roll: Direction | null, docks = true): Mover => ({ slot, at: block, roll, docks }); // prettier-ignore
const ends = (map: BoardMap, movers: Mover[]) => resolveTurn(map, movers).steps.map((s) => s.end);

describe("moving together", () => {
  it("bounces both when they'd land on the same cell", () => {
    const r = resolveTurn(open(), [mover(0, at(2, 5), "east"), mover(1, at(6, 5), "west")]);
    expect(r.steps.map((s) => s.end)).toEqual(["bounced", "bounced"]);
    expect(r.waves).toEqual([[{ slot: 0, why: "overlap", with: [1] }, { slot: 1, why: "overlap", with: [0] }]]); // prettier-ignore
    expect(r.steps[0].to).toEqual(at(2, 5));
  });

  it("bounces off a block that waits", () => {
    const r = resolveTurn(open(), [mover(0, at(2, 5), "east"), mover(1, at(4, 5), null)]);
    expect(r.steps.map((s) => s.end)).toEqual(["bounced", "stayed"]);
    expect(r.waves).toEqual([[{ slot: 0, why: "blocked", with: [1] }]]);
  });

  it("bounces both when they'd trade places", () => {
    // They land beside each other's middles without sharing a cell: only the swap rule stops this.
    const a = at(3, 5, "lieX");
    const b = at(5, 5, "lieX");
    const r = resolveTurn(open(), [mover(0, a, "east"), mover(1, b, "west")]);
    expect(overlaps(roll(a, "east"), roll(b, "west"))).toBe(false);
    expect(r.waves).toEqual([[{ slot: 0, why: "swap", with: [1] }, { slot: 1, why: "swap", with: [0] }]]); // prettier-ignore
  });

  it("lets one block follow another", () => {
    expect(ends(open(), [mover(0, at(2, 5, "lieY"), "east"), mover(1, at(3, 5, "lieY"), "east")])).toEqual(["moved", "moved"]); // prettier-ignore
  });

  it("sends a bump back down the line", () => {
    // 0 follows 1. 1 and 2 collide, so in the second pass 1 is in 0's way.
    const r = resolveTurn(open(), [
      mover(0, at(2, 5, "lieY"), "east"),
      mover(1, at(3, 5, "lieY"), "east"),
      mover(2, at(5, 5, "lieY"), "west"),
    ]);
    expect(r.steps.map((s) => s.end)).toEqual(["bounced", "bounced", "bounced"]);
    expect(r.waves.map((w) => w.map((b) => [b.slot, b.why]))).toEqual([
      [[1, "overlap"], [2, "overlap"]],
      [[0, "blocked"]],
    ]); // prettier-ignore
  });
});

describe("falling and docking", () => {
  const holes = open({ rows: ["............", ...Array<string>(10).fill("...~........"), "..##........"] });

  it("falls over a gap, off the edge, and standing on a fragile tile, but not lying across one", () => {
    expect(ends(holes, [mover(0, at(2, 1), "south")])).toEqual(["fell"]);
    expect(ends(holes, [mover(0, at(0, 5), "west")])).toEqual(["fell"]);
    expect(ends(holes, [mover(0, at(1, 5, "lieX"), "east")])).toEqual(["fell"]);
    expect(ends(holes, [mover(0, at(1, 5), "east")])).toEqual(["moved"]);
    expect(resolveTurn(holes, [mover(0, at(0, 5), "west")]).steps[0].to).toEqual(at(-2, 5, "lieX"));
  });

  it("bounces rather than falls", () => {
    const r = resolveTurn(holes, [mover(0, at(2, 1, "lieX"), "south"), mover(1, at(4, 0, "lieY"), "west")]);
    expect(r.steps.map((s) => s.end)).toEqual(["bounced", "bounced"]);
  });

  it("docks only standing up, and only on its own goal", () => {
    const map = open({ slots: [{ start: { x: 0, y: 0 }, goal: { x: 5, y: 5 } }, { start: { x: 1, y: 0 }, goal: { x: 9, y: 9 } }] }); // prettier-ignore
    expect(ends(map, [mover(0, at(3, 5, "lieX"), "east")])).toEqual(["docked"]);
    expect(ends(map, [mover(0, at(3, 5), "east")])).toEqual(["moved"]);
    expect(ends(map, [mover(1, at(3, 5, "lieX"), "east")])).toEqual(["moved"]);
    expect(ends(map, [mover(0, at(3, 5, "lieX"), "east", false)])).toEqual(["moved"]);
  });

  it("comes back once the start is free, after everyone has moved", () => {
    const map = open();
    const start = map.slots[0].start;
    expect(ends(map, [mover(0, null, null), mover(1, standing(start), null)])).toEqual(["delayed", "stayed"]);
    expect(ends(map, [mover(0, null, null), mover(1, standing(start), "south")])).toEqual(["spawned", "moved"]);
    // One that falls while crossing it isn't in the way. One that lands there is.
    expect(ends(map, [mover(0, null, null), mover(1, at(1, 11), "west")])).toEqual(["spawned", "fell"]);
    expect(ends(map, [mover(0, null, null), mover(1, at(0, 9, "lieY"), "north")])).toEqual(["delayed", "moved"]);
  });

  it("gives a shared start to the lower slot", () => {
    const same = { start: { x: 4, y: 4 }, goal: { x: 0, y: 0 } };
    const map = open({ slots: [same, same] });
    expect(ends(map, [mover(1, null, null), mover(0, null, null)])).toEqual(["spawned", "delayed"]);
  });
});

it("gives the same answer whatever order the blocks are listed in, and never leaves two on one cell", () => {
  const rng = streamFor("orders", 7);
  let cascades = 0;
  for (let n = 0; n < 4000; n++) {
    const rows = Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => (rng() < 0.08 ? "#" : rng() < 0.1 ? "~" : ".")).join("")); // prettier-ignore
    const cell = () => ({ x: Math.floor(rng() * 6), y: Math.floor(rng() * 6) });
    const count = 2 + Math.floor(rng() * 6);
    const map: BoardMap = {
      id: "r",
      rows,
      slots: Array.from({ length: count }, () => ({ start: cell(), goal: cell() })),
    };
    const movers: Mover[] = [];
    for (let slot = 0; slot < count; slot++) {
      const block: Block = { ...cell(), orient: (["stand", "lieX", "lieY"] as const)[Math.floor(rng() * 3)] };
      const free = rng() > 0.15 && !falls(map, block) && !movers.some((m) => m.at && overlaps(m.at, block));
      movers.push(mover(slot, free ? block : null, free && rng() > 0.15 ? DIRECTIONS[Math.floor(rng() * 4)] : null, rng() > 0.2)); // prettier-ignore
    }
    const want = resolveTurn(map, movers);
    if (want.waves.length > 1) cascades++;
    for (let i = 0; i < 4; i++) expect(resolveTurn(map, shuffle(rng, movers))).toEqual(want);
    const left = want.steps.flatMap((s) => placeAfter(s) ?? []);
    left.forEach((a, i) => left.slice(i + 1).forEach((b) => expect(overlaps(a, b)).toBe(false)));
    for (const m of movers) if (m.at) for (const d of safeRolls(map, m.at)) expect(falls(map, roll(m.at, d))).toBe(false); // prettier-ignore
  }
  expect(cascades).toBeGreaterThan(20);
});

it("turns and flips a map without changing the game on it", () => {
  const map = open({ rows: ["#..", "~.."], slots: [{ start: { x: 0, y: 0 }, goal: { x: 2, y: 1 } }] });
  expect(transformMap(map, 0)).toEqual(map);
  expect(transformMap(map, 1)).toEqual({ id: "test", rows: ["..", "..", "#~"], slots: [{ start: { x: 1, y: 0 }, goal: { x: 0, y: 2 } }] }); // prettier-ignore
  expect(transformMap(map, 4).rows).toEqual(["..#", "..~"]);
  expect(new Set([0, 1, 2, 3, 4, 5, 6, 7].map((t) => transformMap(map, t).rows.join("/"))).size).toBe(8);
});
