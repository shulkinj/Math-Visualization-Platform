import { describe, expect, it } from "vitest";
import { mulberry32, pick } from "../../core/math";
import { type Board, type Cell, footprint, isHome, type Move, MOVES, roll, standing } from "./board";
import { DIFFICULTIES, LIBRARY } from "./boards";
import { getsHome, isRoute, play, track } from "./run";
import { solveAlone, solveTogether, wayAround } from "./solve";

const open = (w: number, h: number) => Array<string>(h).fill(".".repeat(w));
const board = (rows: string[], blocks: [Cell, Cell][], loops: Board["loops"] = []): Board => ({
  id: "t",
  rows,
  blocks: blocks.map(([start, goal]) => ({ start, goal })),
  loops,
});
const at = (x: number, y: number): Cell => ({ x, y });

describe("a run", () => {
  it("gets a block home, and not a turn before it stands on its goal", () => {
    const b = board(open(5, 1), [[at(0, 0), at(3, 0)]]);
    expect(play(b, ["e"])).toMatchObject({ turns: 1, home: [], done: false });
    expect(play(b, ["ee"])).toMatchObject({ turns: 2, home: [0], done: true, bumped: [] });
  });

  it("stops at the first bump and says who was in it", () => {
    const b = board(open(7, 2), [[at(0, 0), at(6, 0)], [at(6, 0), at(0, 0)], [at(0, 1), at(0, 0)]]); // prettier-ignore
    expect(play(b, ["ee", "ww", ""])).toMatchObject({ turns: 2, bumped: [0, 1], done: false });
  });

  it("bumps into a block that's waiting, or whose route has ended", () => {
    const b = board(open(6, 1), [[at(0, 0), at(5, 0)], [at(3, 0), at(0, 0)]]); // prettier-ignore
    expect(play(b, ["ee", ""]).bumped).toEqual([0, 1]);
    expect(play(b, ["ee", "--"]).bumped).toEqual([0, 1]);
  });

  it("lets a block follow one that moves away, but not trade places", () => {
    const b = board(open(8, 1), [[at(0, 0), at(6, 0)], [at(1, 0), at(7, 0)]]); // prettier-ignore
    expect(play(b, ["e", "e"]).bumped).toEqual([0, 1]);
    const c = board(open(8, 1), [[at(0, 0), at(6, 0)], [at(2, 0), at(7, 0)]]); // prettier-ignore
    expect(play(c, ["e", "e"]).bumped).toEqual([]);
    // Two lying side by side that swap: neither ends where the other does, so only the swap rule catches it.
    const d = board(open(4, 4), [[at(0, 0), at(3, 3)], [at(1, 0), at(0, 3)]]); // prettier-ignore
    expect(play(d, ["ne", "nw"])).toMatchObject({ turns: 2, bumped: [0, 1] });
  });

  it("takes a block out of the way once it's home", () => {
    const b = board(open(7, 1), [[at(0, 0), at(3, 0)], [at(6, 0), at(0, 0)]]); // prettier-ignore
    // Blue is on its goal on turn 2, and Red rolls over that tile on turn 4.
    expect(play(b, ["ee", "--wwww"])).toMatchObject({ done: true, turns: 6 });
    expect(play(b, ["ee", "ww"]).bumped).toEqual([0, 1]);
  });

  it("keeps the gray blocks going round", () => {
    const b = board(open(6, 3), [[at(0, 0), at(5, 0)]], [{ start: at(3, 0), route: "nnss" }]); // prettier-ignore
    expect(play(b, ["ee"]).bumped).toEqual([]);
    expect(play(b, ["-ee"]).bumped).toEqual([]);
    expect(play(b, ["--ee"]).bumped).toEqual([0, 1]);
  });

  it("knows which routes the planner allows", () => {
    const b = board(["....#", "....."], [[at(0, 0), at(3, 0)]]);
    expect(isRoute(b, 0, "ee")).toBe(true);
    expect(getsHome(b, 0, "ee")).toBe(true);
    expect(isRoute(b, 0, "eew")).toBe(false); // it's home already
    expect(isRoute(b, 0, "s")).toBe(false);
    expect(isRoute(b, 0, "en-")).toBe(true);
    expect(isRoute(b, 0, "ene")).toBe(true);
    expect(isRoute(b, 0, "-".repeat(25))).toBe(false);
  });
});

/** The rules again, written another way: paint every tile, turn by turn, with nothing shared but the rolls. */
function paint(b: Board, routes: string[]) {
  const all = [...b.blocks.map((x, i) => ({ start: x.start, goal: x.goal as Cell | null, r: routes[i], loop: false })), ...b.loops.map((l) => ({ start: l.start, goal: null, r: l.route, loop: true }))]; // prettier-ignore
  let now = all.map((x) => ({ b: standing(x.start), gone: false }));
  const longest = Math.max(0, ...routes.map((r) => r.length));
  const cells = (x: { b: Parameters<typeof footprint>[0] }) => footprint(x.b).map((c) => c.x * 100 + c.y);
  for (let t = 0; t < longest; t++) {
    const next = now.map((x, i) => ({ ...x, b: x.gone ? x.b : roll(x.b, ((all[i].loop ? all[i].r[t % all[i].r.length] : all[i].r[t]) ?? "-") as Move) })); // prettier-ignore
    const hit = new Set<number>();
    for (let i = 0; i < all.length; i++)
      for (let j = 0; j < i; j++) {
        if (now[i].gone || now[j].gone) continue;
        const [was, is, other, others] = [cells(now[i]), cells(next[i]), cells(now[j]), cells(next[j])];
        const together = is.some((c) => others.includes(c));
        const through = is.some((c) => other.includes(c)) && others.some((c) => was.includes(c));
        if (together || through) hit.add(i).add(j);
      }
    if (hit.size) return { turns: t + 1, bumped: [...hit].sort((a, c) => a - c), done: false };
    now = next.map((x, i) => ({ ...x, gone: x.gone || (all[i].goal !== null && isHome(x.b, all[i].goal!)) }));
  }
  return { turns: longest, bumped: [], done: now.slice(0, b.blocks.length).every((x) => x.gone) };
}

const ALL = Object.values(LIBRARY).flatMap((l) => DIFFICULTIES.flatMap((d) => l[d]));
/** A route anyone could make in the planner. */
function anyRoute(b: Board, block: number, rng: () => number) {
  let route = "";
  for (let i = Math.floor(rng() * 14); i > 0; i--) {
    const options = MOVES.filter((m) => isRoute(b, block, route + m));
    if (!options.length) break;
    route += pick(rng, options);
  }
  return route;
}

describe("checked another way", () => {
  it("agrees with a second version of the rules on 20,000 random runs", () => {
    const rng = mulberry32(3);
    let bumped = 0;
    for (let i = 0; i < 20_000; i++) {
      const b = pick(rng, ALL);
      const routes = b.blocks.map((_, j) => anyRoute(b, j, rng));
      const run = play(b, routes);
      if (run.bumped.length) bumped++;
      const { turns, bumped: who, done } = run;
      expect({ turns, bumped: who, done }).toEqual(paint(b, routes));
    }
    expect(bumped).toBeGreaterThan(2000);
    expect(bumped).toBeLessThan(18_000);
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8])(
    "agrees with trying every pair of positions, on small random boards (%i)",
    (seed) => {
      const rng = mulberry32(seed);
      let solved = 0;
      for (let i = 0; i < 30; i++) {
        const rows = Array.from({ length: 4 }, () =>
          Array.from({ length: 4 }, () => (rng() < 0.15 ? "#" : ".")).join(""),
        );
        const floor = [...Array(16).keys()].map((n) => at(n % 4, Math.floor(n / 4))).filter((c) => rows[3 - c.y][c.x] === "."); // prettier-ignore
        const spots = [...floor].sort(() => rng() - 0.5).slice(0, 4);
        if (spots.length < 4) continue;
        const b = board(rows, [[spots[0], spots[1]], [spots[2], spots[3]]]); // prettier-ignore
        const best = solveTogether(b, 10)?.best ?? null;
        expect([rows, best]).toEqual([rows, every(b, 10)]);
        if (best !== null) solved++;
      }
      expect(solved).toBeGreaterThan(5);
    },
    30_000,
  );

  it("finds one block's best way whether it's alone or one of several", () => {
    for (const d of DIFFICULTIES)
      for (const p of LIBRARY[1][d]) expect(solveTogether(p)!.best).toBe(solveAlone(p)!.length);
  });

  it("goes around routes that are already planned", () => {
    for (const p of LIBRARY[3].easy) {
      const others = p.blocks.flatMap((_, i) => (i ? [i] : []));
      const movers = others.map((i) => ({ at: (t: number) => (t > p.answer[i].length ? null : track(p.blocks[i].start, p.answer[i])[t]), move: () => "-" as Move })); // prettier-ignore
      const way = wayAround(p, 0, movers, { settled: 24 })!;
      expect(way.length).toBeLessThanOrEqual(p.best);
      expect(play(p, [way, ...others.map((i) => p.answer[i])]).done).toBe(true);
    }
  });
});

/** The fewest turns for two blocks, by trying everything, one turn at a time. */
function every(b: Board, max: number): number | null {
  let edge = new Set([""].map(() => "|"));
  const seen = new Set<string>();
  for (let t = 0; t <= max; t++) {
    const next = new Set<string>();
    for (const e of edge) {
      const [p, q] = e.split("|");
      if (play(b, [p, q]).done) return t;
      for (const m of MOVES)
        for (const n of MOVES) {
          const [a, c] = [getsHome(b, 0, p) ? p : p + m, getsHome(b, 1, q) ? q : q + n];
          if (!isRoute(b, 0, a) || !isRoute(b, 1, c) || play(b, [a, c]).bumped.length) continue;
          const key = JSON.stringify([track(b.blocks[0].start, a).at(-1), track(b.blocks[1].start, c).at(-1)]);
          if (seen.has(key)) continue;
          seen.add(key);
          next.add(`${a}|${c}`);
        }
    }
    edge = next;
  }
  return null;
}
