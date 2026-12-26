import { describe, expect, it } from "vitest";
import { isOnLine, lineText, mulberry32, parseLine, type Direction } from "../../../core/math";
import { defaultsOf } from "../../../core/params";
import type { GameEvent } from "../../../multiplayer/game";
import { playThrough } from "../../../multiplayer/testing/playthrough";
import { directionTo, equationOf, VERTICAL, type Point } from "../board";
import game from "../index";
import type { Action, PlayerView, State } from "./game";
import { crossings, hintSpots } from "./intel";
import {
  autoHide,
  canHide,
  creditGroup,
  placeBase,
  resolveVolley,
  type Fighter,
  type Hit,
  type Orders,
  type PlanLine,
} from "./rules";
import type { StormEntry } from "./events";
import { claimText, outcome } from "./text";
import { floatChests, sidesReaching, type FloatingChest } from "./treasure";

const fire = (rise: number, run: number): PlanLine => ({ kind: "fire", rise, run });
const scan = (rise: number, run: number): PlanLine => ({ kind: "scan", rise, run });
const fighter = (id: string, base: Point, vaults: Point[] = [], more: Partial<Fighter> = {}): Fighter => ({
  id,
  base,
  vaults,
  coins: 10,
  ...more,
});

const NAMES = ["ana", "ben", "cam", "dee", "eli", "flo", "gus", "hal"];
type Options = Partial<{
  tutorial: boolean;
  equationBonus: boolean;
  volleys: number;
  energyPerVolley: number;
  timer: "off" | "60";
  intersectionHints: boolean;
  relocateRange: number;
  announceMoves: boolean;
  events: "off" | "random" | "host";
  eventEvery: number;
  eventMirror: boolean;
  eventSwap: boolean;
  eventDrift: boolean;
  eventPreview: boolean;
  scanSides: boolean;
  treasure: number;
}>;

/** A running game. `bases` and `teams` replace the random ones, in player order. */
function setUp(n: number, config: Options = {}, { bases = [] as Point[], teams = [] as string[], seed = 7 } = {}) {
  let state = game.init({
    config: {
      ...defaultsOf(game.config),
      ruleset: "fleet",
      timer: "off",
      tutorial: false,
      scanSides: false,
      treasure: 0,
      ...config,
    },
    players: NAMES.slice(0, n).map((id, i) => ({ id, name: id, ...(teams[i] && { teamId: teams[i] }) })),
    now: 0,
    rng: mulberry32(seed),
  }) as State;
  state = { ...state, players: state.players.map((p, i) => ({ ...p, base: bases[i] ?? p.base })) };
  const send = (event: GameEvent<Action>, now = 0) => {
    state = game.reduce(state, event, { now, rng: mulberry32(0) }).state as State;
    return state;
  };
  const act = (playerId: string, action: Action, now = 0) => send({ type: "action", playerId, action }, now);
  return {
    get state() {
      return state;
    },
    set state(s: State) {
      state = s;
    },
    send,
    act,
    /** Fails if the game refuses, so a test can't go on with vaults it didn't mean to have. */
    hide: (id: string, ...vaults: Point[]) => {
      const before = state;
      expect(
        act(id, { type: "hide", round: state.round, vaults, lock: true }),
        `${id} at ${vaults.join(" ")}`,
      ).not.toBe(before);
    },
    plan: (id: string, ...plan: PlanLine[]) => act(id, { type: "plan", round: state.round, plan, lock: true }),
    readyAll: () => {
      const { round } = state;
      for (const p of state.players) act(p.id, { type: "ready", round });
    },
    skip: () => send({ type: "host", command: "skip" }),
    view: (id: string) => game.viewForPlayer(state, id) as PlayerView,
    coins: () => Object.fromEntries(state.players.map((p) => [p.id, p.coins])),
    player: (id: string) => state.players.find((p) => p.id === id)!,
  };
}

/** The bases from the design notes, and the point where their two lines cross. */
const A: Point = [-8, -2];
const B: Point = [6, -1];
const CROSS: Point = [-2, 7];

describe("lines and vaults", () => {
  const hits = (base: Point, d: Direction, vault: Point) => {
    const r = resolveVolley(1, [fighter("a", base), fighter("b", [12, 12], [vault])], { a: [{ kind: "fire", ...d }] });
    return r.fired.a[0][2] === 1;
  };

  it("are matched exactly, for vertical, flat, falling and steep lines", () => {
    expect(hits([3, -2], VERTICAL, [3, 11])).toBe(true);
    expect(hits([3, -2], VERTICAL, [4, 11])).toBe(false);
    expect(hits([3, -2], { rise: 0, run: 1 }, [-12, -2])).toBe(true);
    expect(hits([3, -2], { rise: 0, run: 1 }, [-12, -1])).toBe(false);
    expect(hits([3, -2], { rise: -2, run: 3 }, [-3, 2])).toBe(true);
    expect(hits([3, -2], { rise: 2, run: 3 }, [-3, 2])).toBe(false);
    expect(hits([-10, -10], { rise: 6, run: 5 }, [0, 2])).toBe(true);
    // Off by less than a tenth of a square is still a miss.
    expect(hits([-12, 0], { rise: 1, run: 6 }, [11, 4])).toBe(false);
  });

  it("match the example: the lines meet at (-2, 7), with these equations", () => {
    expect(lineText(equationOf(A, { rise: 3, run: 2 }))).toBe("y = 3/2 x + 10");
    expect(lineText(equationOf(B, { rise: -1, run: 1 }))).toBe("y = -x + 5");
    expect(
      crossings([
        { from: A, rise: 3, run: 2 },
        { from: B, rise: -1, run: 1 },
      ]),
    ).toEqual([CROSS]);
  });
});

describe("a volley", () => {
  const owner = (more?: Partial<Fighter>) => fighter("c", [10, 10], [CROSS, [-12, 12]], more);
  const board = (more?: Partial<Fighter>) => [fighter("a", A), fighter("b", B), owner(more)];

  it("gives one shooter 2 of the owner's coins", () => {
    const r = resolveVolley(3, board(), { a: [fire(3, 2)] });
    expect(r.coins).toEqual({ a: 12, b: 10, c: 8 });
    expect(r.log.a).toEqual([[3, "fire", 3, 2, [["c", 2, 0]]]]);
    expect(r.killcams.c).toEqual([
      { vault: 0, lost: 2, burned: false, lines: [{ by: "a", from: A, rise: 3, run: 2 }] },
    ]);
  });

  it("burns the coins when two shooters hit the same vault", () => {
    const r = resolveVolley(1, board(), { a: [fire(3, 2)], b: [fire(-1, 1)] });
    expect(r.coins).toEqual({ a: 10, b: 10, c: 8 });
    expect(r.log.a[0][4]).toEqual([["c", 0, 1]]);
    expect(r.log.b[0][4]).toEqual([["c", 0, 1]]);
    expect(r.killcams.c[0]).toMatchObject({ lost: 2, burned: true });
    expect(r.killcams.c[0].lines.map((l) => l.by)).toEqual(["a", "b"]);
  });

  it("never takes more than the owner has", () => {
    expect(resolveVolley(1, board({ coins: 1 }), { a: [fire(3, 2)] }).coins).toEqual({ a: 11, b: 10, c: 0 });
    expect(resolveVolley(1, board({ coins: 0 }), { a: [fire(3, 2)] }).coins).toEqual({ a: 10, b: 10, c: 0 });
    // Both vaults hit with 3 coins: 2, then the 1 that's left.
    const both = [
      fighter("a", [0, 0]),
      fighter(
        "b",
        [9, 9],
        [
          [2, 0],
          [0, 2],
        ],
        { coins: 3 },
      ),
    ];
    expect(resolveVolley(1, both, { a: [fire(0, 1), fire(1, 0)] }).coins).toEqual({ a: 13, b: 0 });
  });

  it("doesn't let coins won this volley be stolen in the same volley", () => {
    const duel = [fighter("a", [0, 0], [[5, 6]], { coins: 0 }), fighter("b", [5, 0], [[0, 3]])];
    const plans = { a: [fire(1, 0)], b: [fire(1, 0)] };
    const expected = { a: 2, b: 8 };
    expect(resolveVolley(1, duel, plans).coins).toEqual(expected);
    expect(resolveVolley(1, [...duel].reverse(), plans).coins).toEqual(expected);
  });

  it("hits stacked vaults of different owners, each on its own", () => {
    const r = resolveVolley(1, [...board(), fighter("d", [-9, 9], [CROSS])], { a: [fire(3, 2)] });
    expect(r.coins).toEqual({ a: 14, b: 10, c: 8, d: 8 });
    expect(r.fired.a).toEqual([[3, 2, 2]]);
    expect((r.log.a[0][4] as Hit[]).map((h) => h[0])).toEqual(["c", "d"]);
  });

  it("keeps scans silent: only the scanner hears, and no coins move", () => {
    const r = resolveVolley(1, board(), { a: [scan(3, 2), scan(0, 1)], b: [fire(-1, 1)] });
    expect(r.log.a).toEqual([
      [1, "scan", 3, 2, 1],
      [1, "scan", 0, 1, 0],
    ]);
    expect(r.fired).toEqual({ b: [[-1, 1, 1]] });
    // The scan on the same vault doesn't turn Ben's steal into a burn.
    expect(r.coins).toEqual({ a: 10, b: 12, c: 8 });
    expect(r.killcams.c[0].lines.map((l) => l.by)).toEqual(["b"]);
  });

  it("ignores your own vaults", () => {
    const r = resolveVolley(1, [fighter("a", [0, 0], [[2, 2]]), fighter("b", B)], { a: [fire(1, 1), scan(1, 1)] });
    expect(r.fired.a).toEqual([[1, 1, 0]]);
    expect(r.log.a[1][4]).toBe(0);
    expect(r.killcams).toEqual({});
  });
});

describe("teams", () => {
  const red = { teamId: "red" };

  it("share coins evenly, with the remainder to the lowest id", () => {
    expect(creditGroup(2, ["b", "a"])).toEqual({ a: 1, b: 1 });
    expect(creditGroup(2, ["c", "b", "a"])).toEqual({ a: 2, b: 0, c: 0 });
    expect(creditGroup(1, ["b", "a"])).toEqual({ a: 1, b: 0 });
    expect(creditGroup(5, ["b", "a", "b"])).toEqual({ a: 3, b: 2 });
    expect(creditGroup(0, ["a"])).toEqual({ a: 0 });
  });

  it("count as one shooter", () => {
    const team = [fighter("a", A, [], red), fighter("b", B, [], red), fighter("c", [10, 10], [CROSS])];
    const r = resolveVolley(1, team, { a: [fire(3, 2)], b: [fire(-1, 1)] });
    expect(r.coins).toEqual({ a: 11, b: 11, c: 8 });
    expect(r.log.b[0][4]).toEqual([["c", 1, 0]]);
    expect(r.killcams.c[0].burned).toBe(false);
  });

  it("burn against a shooter outside the team", () => {
    const board = [
      fighter("a", A, [], red),
      fighter("b", B, [], red),
      fighter("d", [-2, -9]),
      fighter("c", [10, 10], [CROSS]),
    ];
    const r = resolveVolley(1, board, { a: [fire(3, 2)], b: [fire(-1, 1)], d: [fire(1, 0)] });
    expect(r.coins).toEqual({ a: 10, b: 10, c: 8, d: 10 });
  });

  it("never hurt each other, and scans skip teammates", () => {
    const team = [fighter("a", A, [], red), fighter("b", B, [CROSS], red), fighter("c", [10, 10])];
    const r = resolveVolley(1, team, { a: [fire(3, 2), scan(3, 2)] });
    expect(r.coins).toEqual({ a: 10, b: 10, c: 10 });
    expect(r.fired.a).toEqual([[3, 2, 0]]);
    expect(r.log.a[1][4]).toBe(0);
  });

  it("see each other's vaults, and nothing else that's hidden", () => {
    const g = setUp(4, {}, { teams: ["red", "blue", "red", "blue"], bases: [A, B, [10, 10], [-2, -9]] });
    g.hide("ana", [1, 2], [3, 5]);
    expect(g.view("cam").allies).toEqual([
      {
        id: "ana",
        vaults: [
          [1, 2],
          [3, 5],
        ],
      },
    ]);
    expect(g.view("ben").allies).toEqual([{ id: "dee", vaults: [] }]);
    g.skip();
    g.plan("ana", scan(5, 6));
    expect(JSON.stringify(g.view("cam"))).not.toContain("scan");
    for (let seed = 0; seed < 5; seed++)
      playThrough(game, { seed, players: 8, teams: 2 + (seed % 3), config: { ruleset: "fleet", timer: "off" } });
  });
});

describe("places", () => {
  it("gives every base its own space, a little less for a big group on a small board", () => {
    for (let n = 2; n <= 8; n++)
      for (let size = 6; size <= 14; size++)
        for (let seed = 0; seed < 40; seed++) {
          const rng = mulberry32(seed);
          const bases: Point[] = [];
          while (bases.length < n) bases.push(placeBase(rng, size, bases, []));
          const ok = bases.flat().every((c) => Number.isInteger(c) && Math.abs(c) <= size);
          const gaps = bases.flatMap((a, i) =>
            bases.slice(0, i).map((b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]))),
          );
          const least = size >= 8 || n <= 4 ? 4 : 3;
          expect(ok && Math.min(...gaps) >= least, `${n} players, size ${size}, seed ${seed}`).toBe(true);
        }
  });

  it("plays whole games on the smallest board", () => {
    const smallest = game.config.arenaHalfSize.min;
    for (let players = 2; players <= 8; players++)
      playThrough(game, {
        seed: players,
        players,
        config: { ruleset: "fleet", timer: "off", arenaHalfSize: smallest, events: "random", eventEvery: 1 },
      });
  });

  it("hides vaults on free points that a rival can reach, keeping any already chosen", () => {
    for (let seed = 0; seed < 200; seed++) {
      const chosen: Point[] = seed % 2 ? [[1, 1]] : [];
      const vaults = autoHide(mulberry32(seed), chosen, [A, B], [B], 12);
      expect(vaults).toHaveLength(2);
      expect(canHide(vaults, [A, B], [B], 12)).toBe(true);
      expect(vaults.slice(0, chosen.length)).toEqual(chosen);
      for (const v of vaults.slice(chosen.length)) expect(directionTo(B, v)).not.toBeNull();
    }
  });

  it("refuses bases, repeats and points off the board", () => {
    expect(canHide([A, [0, 0]], [A, B], [], 12)).toBe(false);
    expect(
      canHide(
        [
          [0, 0],
          [0, 0],
        ],
        [A],
        [],
        12,
      ),
    ).toBe(false);
    expect(canHide([[13, 0]], [A], [], 12)).toBe(false);
    expect(canHide([[0.5, 0]], [A], [], 12)).toBe(false);
    expect(
      canHide(
        [
          [12, -12],
          [0, 0],
        ],
        [A],
        [],
        12,
      ),
    ).toBe(true);
  });
});

describe("hiding", () => {
  it("refuses points that no rival could ever hit", () => {
    // From A to (5, 5) is up 7 and right 13. From B it is up 6 and left 1.
    expect(canHide([[5, 5]], [A, B], [A], 12)).toBe(false);
    expect(canHide([[5, 5]], [A, B], [B], 12)).toBe(true);
    expect(canHide([[5, 5]], [A], [], 12)).toBe(true); // nobody left to hide from
    const g = setUp(2, {}, { bases: [A, B] });
    const before = g.state;
    g.act("ben", { type: "hide", round: 0, vaults: [[5, 5]], lock: false });
    g.act("ben", {
      type: "hide",
      round: 0,
      vaults: [
        [1, 1],
        [5, 5],
      ],
      lock: true,
    });
    expect(g.state).toBe(before);
    expect(g.view("ben").mine!.rivals).toEqual([A]);
  });

  it("doesn't count a teammate as a rival", () => {
    const g = setUp(3, {}, { bases: [A, B, [-2, -9]], teams: ["red", "red", "blue"] });
    expect(g.view("ana").mine!.rivals).toEqual([[-2, -9]]);
    const before = g.state;
    g.act("ana", { type: "hide", round: 0, vaults: [[6, 5]], lock: false }); // only Ben could hit it
    expect(g.state).toBe(before);
  });

  it("starts the first volley once everyone has hidden two", () => {
    const g = setUp(2, {}, { bases: [A, B] });
    g.hide("ana", [1, 1], [2, 2]);
    expect(g.state).toMatchObject({ phase: "hide", round: 0 });
    g.act("ben", { type: "hide", round: 0, vaults: [[1, 1]], lock: true });
    expect(g.state.phase).toBe("hide");
    g.hide("ben", [1, 1], [4, 4]);
    expect(g.state).toMatchObject({ phase: "plan", round: 1 });
    expect(g.coins()).toEqual({ ana: 10, ben: 10 });
  });

  it("keeps a half-finished choice and fills in the rest when time runs out", () => {
    const g = setUp(2, { timer: "60" }, { bases: [A, B] });
    g.act("ana", { type: "hide", round: 0, vaults: [[1, 1]], lock: false });
    g.send({ type: "tick" }, 60_000);
    expect(g.state.phase).toBe("plan");
    expect(g.player("ana").vaults[0]).toEqual([1, 1]);
    for (const p of g.state.players)
      expect(
        canHide(
          p.vaults,
          g.state.players.map((q) => q.base!),
          g.state.players.filter((q) => q !== p).map((q) => q.base!),
          12,
        ),
      ).toBe(true);
    expect(g.player("ben").vaults).toHaveLength(2);
  });
});

describe("planning", () => {
  const ready = (config?: Options) => {
    const g = setUp(2, config);
    g.skip();
    return g;
  };

  it("allows as many lines as there is energy, and no repeats", () => {
    const g = ready();
    g.plan("ana", fire(1, 1), fire(1, 2), fire(1, 3), fire(1, 4));
    g.plan("ana", fire(1, 2), fire(2, 4));
    expect(g.state.done).toEqual([]);
    g.plan("ana", fire(1, 2), scan(1, 2), fire(-1, 2));
    expect(g.state.done).toEqual(["ana"]);
  });

  it("uses an unfinished plan when time runs out, and lets a plan be empty", () => {
    const g = ready({ timer: "60" });
    g.act("ana", { type: "plan", round: 1, plan: [scan(1, 0)], lock: false });
    g.plan("ben");
    g.send({ type: "tick" }, 60_000);
    expect(g.state.phase).toBe("report");
    expect(g.view("ana").mine!.log).toHaveLength(1);
    expect(g.view("ben").mine!.log).toHaveLength(0);
  });

  it("checks what browsers send, and puts slopes in lowest terms", () => {
    const parse = (plan: unknown) => game.parseAction({ type: "plan", round: 1, plan, lock: true });
    expect(parse([{ kind: "fire", rise: 2, run: 4 }])).toMatchObject({ plan: [fire(1, 2)] });
    expect(parse([{ kind: "scan", rise: 0, run: 5 }])).toMatchObject({ plan: [scan(0, 1)] });
    expect(parse([{ kind: "fire", rise: -6, run: 3 }])).toMatchObject({ plan: [fire(-2, 1)] });
    for (const bad of [
      null,
      "x",
      [null],
      [{ kind: "nuke", rise: 1, run: 1 }],
      [fire(7, 1)],
      [fire(1, -1)],
      [fire(2, 0)],
    ])
      expect(parse(bad), JSON.stringify(bad)).toBeNull();
    for (const vaults of [
      undefined,
      [[1]],
      [[1, "2"]],
      [[1, 2.5]],
      [
        [1, 2],
        [3, 4],
        [5, 6],
      ],
    ])
      expect(game.parseAction({ type: "hide", round: 0, vaults, lock: true })).toBeNull();
  });
});

describe("running out of coins", () => {
  it("brings a player back next volley with 4 coins and two new hiding places", () => {
    const g = setUp(2, {}, { bases: [A, B] });
    g.hide("ana", [0, 0], [1, 0]);
    g.hide("ben", CROSS, [12, 8]);
    g.state = { ...g.state, players: g.state.players.map((p) => (p.id === "ben" ? { ...p, coins: 1 } : p)) };
    g.plan("ana", fire(3, 2));
    g.plan("ben");
    expect(g.coins()).toEqual({ ana: 11, ben: 0 });
    g.readyAll();
    expect(g.player("ben")).toMatchObject({ coins: 4, vaults: [], hiding: true, since: 2 });
    expect(g.player("ana")).toMatchObject({ hiding: false, since: 1 });
    // Hide again, for free, and still use all three energy.
    g.hide("ben", [4, 4], [4, 7]);
    g.plan("ben", fire(1, 1), fire(1, 2), fire(1, 3));
    g.plan("ana", fire(3, 2));
    expect(g.state.phase).toBe("report");
    expect(g.player("ben").vaults).toEqual([
      [4, 4],
      [4, 7],
    ]);
    expect(g.view("ana").mine!.log.at(-1)![4]).toEqual([]);
  });

  it("hides for a returning player who runs out of time", () => {
    const g = setUp(2);
    g.skip();
    g.state = { ...g.state, phase: "report", players: g.state.players.map((p) => ({ ...p, coins: 0 })) };
    g.skip();
    g.skip();
    expect(g.state.phase).toBe("report");
    for (const p of g.state.players) expect(p.vaults).toHaveLength(2);
  });
});

describe("the equation bonus", () => {
  const wrote = (text: string, line: PlanLine): PlanLine => ({ ...line, eq: parseLine(text)! });
  const start = (config?: Options) => {
    const g = setUp(2, config, { bases: [A, B] });
    g.hide("ana", [0, 0], [1, 0]);
    g.hide("ben", CROSS, [12, 8]);
    return g;
  };

  it("pays a coin for each right equation, whatever its form, and takes nothing for a wrong one", () => {
    const g = start();
    g.plan("ana", wrote("2y = 3x + 20", fire(3, 2)), wrote("y = -2", fire(0, 1)), wrote("y = x + 9", fire(1, 1)));
    g.plan("ben");
    // Two stolen from Ben, and two right equations.
    expect(g.coins()).toEqual({ ana: 14, ben: 8 });
    expect(g.view("ana").mine!.log.map((e) => e[5])).toEqual([1, 1, undefined]);
  });

  it("doesn't pay for a scan, which would give the scan away, or for a line used before", () => {
    const g = start();
    g.plan("ana", wrote("y = -2", scan(0, 1)));
    g.plan("ben");
    expect(g.coins().ana).toBe(10);
    g.readyAll();
    g.plan("ana", wrote("y = -2", fire(0, 1)), wrote("x = -8", fire(1, 0)));
    g.plan("ben");
    expect(g.coins().ana).toBe(11);
  });

  it("counts an answer that was only a draft when time ran out", () => {
    const g = start({ timer: "60" });
    g.act("ana", { type: "plan", round: 1, plan: [wrote("x = -8", fire(1, 0))], lock: false });
    g.send({ type: "tick" }, 60_000);
    expect(g.coins().ana).toBe(11);
  });

  it("can be turned off", () => {
    const g = start({ equationBonus: false });
    g.plan("ana", wrote("x = -8", fire(1, 0)));
    g.plan("ben");
    expect(g.coins().ana).toBe(10);
  });

  it("never costs a player their fresh start", () => {
    const g = start();
    g.state = { ...g.state, players: g.state.players.map((p) => (p.id === "ben" ? { ...p, coins: 2 } : p)) };
    g.plan("ana", fire(3, 2));
    g.plan("ben", wrote("x = 6", fire(1, 0)));
    expect(g.coins().ben).toBe(1);
    g.readyAll();
    expect(g.player("ben")).toMatchObject({ coins: 5, hiding: true, vaults: [], since: 2 });
    expect(g.player("ben").broke).toBeUndefined();
  });
});

describe("the briefing", () => {
  it("comes first, ends when everyone is ready, and then gives the full time to hide", () => {
    const g = setUp(2, { tutorial: true, timer: "60" });
    expect(g.state.phase).toBe("brief");
    g.act("ana", { type: "ready", round: 0 }, 5000);
    expect(g.state.phase).toBe("brief");
    g.act("ben", { type: "ready", round: 0 }, 50_000);
    expect(g.state).toMatchObject({ phase: "hide", round: 0, endsAt: 110_000, done: [] });
  });

  it("counts someone who came back as a new player, even though they have no base yet", () => {
    const g = setUp(2, { tutorial: true });
    for (const id of ["ana", "ben"]) g.send({ type: "leave", playerId: id, gone: true });
    for (const id of ["ana2", "ben2"]) g.send({ type: "join", player: { id, name: id }, back: false });
    g.act("ana2", { type: "ready", round: 0 });
    expect(g.state.phase).toBe("brief");
    g.act("ben2", { type: "ready", round: 0 });
    expect(g.state.phase).toBe("hide");
    expect(g.player("ben2").base).not.toBeNull();
    expect(g.state.players.map((p) => p.id)).toEqual(["ana2", "ben2"]);
  });

  it("ends for everyone when the teacher skips it, and only skips the briefing", () => {
    const g = setUp(2, { tutorial: true });
    const skip = () => g.send({ type: "host", command: "choose", choice: { skipBriefing: true } });
    skip();
    expect(g.state.phase).toBe("hide");
    skip();
    expect(g.state.phase).toBe("hide");
  });

  it("seats someone who joins during it, and the teacher can move on", () => {
    const g = setUp(2, { tutorial: true });
    g.send({ type: "join", player: { id: "zoe", name: "Zoe" }, back: false });
    g.skip();
    expect(g.state.phase).toBe("hide");
    expect(g.player("zoe")).toMatchObject({ coins: 10, hiding: true });
  });
});

describe("coming and going", () => {
  it("seats a late joiner at the next volley, clear of everyone", () => {
    const g = setUp(3);
    g.skip();
    g.send({ type: "join", player: { id: "zoe", name: "Zoe" }, back: false });
    expect(g.view("zoe").mine).toBeNull();
    g.skip();
    expect(g.coins().zoe).toBe(0);
    g.skip();
    const zoe = g.player("zoe");
    expect(zoe).toMatchObject({ coins: 10, hiding: true, since: 2 });
    for (const p of g.state.players)
      if (p !== zoe) expect(Math.max(...[0, 1].map((i) => Math.abs(p.base![i] - zoe.base![i])))).toBeGreaterThan(3);
  });

  it("doesn't wait for someone who has lost their connection, and clears away someone who left", () => {
    const g = setUp(3);
    g.skip();
    g.plan("ana");
    g.plan("ben");
    expect(g.state.phase).toBe("plan");
    g.send({ type: "leave", playerId: "cam", gone: true });
    expect(g.state.phase).toBe("report");
    g.skip();
    expect(g.state.players.map((p) => p.id)).toEqual(["ana", "ben"]);
  });
});

describe("what each person is told", () => {
  /** Ana hits Ben and misses with another line, and scans. Cam does nothing. */
  function played() {
    const g = setUp(3, {}, { bases: [A, B, [10, 10]] });
    g.hide("ana", [0, 1], [1, 0]);
    g.hide("ben", CROSS, [12, -12]);
    g.hide("cam", [-10, 10], [-9, 3]);
    g.plan("ana", fire(3, 2), fire(0, 1), scan(1, 0));
    g.plan("ben");
    g.plan("cam");
    return g;
  }

  it("shooter: whose vault, and the coins", () => {
    const { log } = played().view("ana").mine!;
    expect(log).toEqual([
      [1, "fire", 3, 2, [["ben", 2, 0]]],
      [1, "fire", 0, 1, []],
      [1, "scan", 1, 0, 0],
    ]);
  });

  it("victim: a killcam with the shooter, the line and the cost", () => {
    const [k] = played().view("ben").mine!.killcams;
    expect(k).toEqual({ vault: 0, lost: 2, burned: false, lines: [{ by: "ana", from: A, rise: 3, run: 2 }] });
    expect(lineText(equationOf(k.lines[0].from, k.lines[0]))).toBe("y = 3/2 x + 10");
  });

  it("everyone else: fired lines with a count, and no scans", () => {
    const g = played();
    const lines = [
      {
        from: A,
        slot: 0,
        shots: [
          [1, 3, 2, 1],
          [1, 0, 1, 0],
        ],
      },
    ];
    for (const v of [game.viewForHost(g.state), g.view("cam")]) {
      expect(v).toMatchObject({ scorch: lines });
      expect(JSON.stringify(v)).not.toContain("scan");
    }
    expect(g.view("cam").mine).toMatchObject({ log: [], killcams: [] });
  });
});

describe("hidden vaults", () => {
  /** Everything in a view that isn't the viewer's own. */
  const others = (g: ReturnType<typeof setUp>, except: string) =>
    JSON.stringify([
      game.viewForHost(g.state),
      ...g.state.players.filter((p) => p.id !== except).map((p) => game.viewForPlayer(g.state, p.id)),
    ]);

  it("change nothing on anyone else's screen, or on the projector, until something hits them", () => {
    const seen = new Set<string>();
    // None of these is on a line fired or scanned below.
    for (const vaults of [
      [
        [0, 1],
        [1, 5],
      ],
      [
        [11, 3],
        [-3, -7],
      ],
      [
        [0, 11],
        [7, 12],
      ],
    ] as Point[][]) {
      const g = setUp(3, { volleys: 2, treasure: 3 }, { bases: [A, B, [10, 10]] });
      const trail: string[] = [];
      const note = () => trail.push(others(g, "ana"));
      g.hide("ana", ...vaults);
      note();
      g.hide("ben", CROSS, [12, -12]);
      g.hide("cam", [-10, 10], [-9, 3]);
      note();
      for (let v = 0; v < 2; v++) {
        g.plan("ana", scan(1, v + 1), fire(3, 2));
        note();
        g.plan("ben", fire(-1, 1), scan(0, 1));
        g.plan("cam", scan(0, 1));
        note();
        if (v === 0) g.readyAll();
      }
      note();
      expect(g.state.phase).toBe("report");
      seen.add(trail.join());
    }
    expect(seen.size).toBe(1);
  });

  it("appear in no one else's view, whole or in part, before the end, then in everyone's", () => {
    let checked = 0;
    let ordered = 0;
    for (let seed = 0; seed < 12; seed++) {
      const g = setUp(
        4,
        { volleys: 4, events: "random", eventEvery: 1, eventPreview: seed % 2 === 0, scanSides: true, treasure: 2 },
        { seed },
      );
      const rng = mulberry32(seed);
      const revealed = () => g.state.phase === "reveal";
      while (!revealed()) {
        for (const { id } of g.state.players) {
          if (revealed()) break;
          const host = JSON.stringify(game.viewForHost(g.state));
          expect(host).not.toMatch(/vaults"|"log"|"plan":|"killcams"|"mine"|"move"|"shield"|"was"|"threats"|"preview"/);
          const { mine, ...shared } = g.view(id);
          const { energy: _e, hints: _h, moveRange: _m, threats: _t, preview: _p, ...rest } = shared;
          // Apart from their own part, players get exactly what the projector shows.
          expect(JSON.stringify(rest)).toBe(host);
          expect(mine!.vaults).toEqual(g.player(id).vaults);
          checked++;
          if (mine!.move || mine!.shield || mine!.was) ordered++;
          const a = game.botAction(g.view(id), rng);
          if (a) g.act(id, game.parseAction(a) as Action);
        }
      }
      for (const p of g.state.players) {
        expect(g.view("ana").players.find((x) => x.id === p.id)!.vaults).toEqual(p.vaults);
        expect(p.vaults).toHaveLength(2);
      }
      expect(JSON.stringify(game.viewForHost(g.state))).toContain('"vaults"');
      expect(game.isFinished(g.state)).toBe(false);
      g.readyAll();
      expect(game.isFinished(g.state)).toBe(true);
    }
    expect(checked).toBeGreaterThan(400);
    expect(ordered).toBeGreaterThan(50);
  });

  it("are shown if the teacher ends the game early", () => {
    const g = setUp(2);
    g.skip();
    g.send({ type: "host", command: "end" });
    expect(game.isFinished(g.state)).toBe(true);
    expect(JSON.stringify(game.viewForHost(g.state))).toContain('"vaults"');
  });
});

describe("scans that count both sides", () => {
  const sided = (before: Fighter[], line: PlanLine, storm: StormEntry | null = null) =>
    resolveVolley(1, before, { a: [line] }, { sides: true, storm }).log.a[0].slice(4);

  it("say how many rival vaults are above, on and below the line", () => {
    const rivals = [
      fighter("a", [0, 0], [[0, 9]]), // your own never count
      fighter("b", B, [[2, 2], [2, 3]]), // prettier-ignore
      fighter("c", [10, 10], [[-4, 0], [5, -5]]), // prettier-ignore
    ];
    expect(sided(rivals, scan(1, 1))).toEqual([1, [2, 1]]);
    // Left and right of a vertical line.
    expect(sided(rivals, scan(1, 0))).toEqual([0, [1, 3]]);
    // Swapping x and y leaves y = x where it was, and turns y = 2x into y = x/2.
    expect(sided(rivals, scan(1, 1), [1, "swap"])).toEqual([1, [2, 1]]);
    expect(sided(rivals, scan(2, 1), [1, "swap"])).toEqual([0, [3, 1]]);
  });

  it("leave teammates out, and stay private", () => {
    const team = [
      fighter("a", A, [], { teamId: "red" }),
      fighter("b", B, [CROSS], { teamId: "red" }),
      fighter("c", [10, 10], [[0, 0]]),
    ];
    expect(sided(team, scan(0, 1))).toEqual([0, [1, 0]]);
    const g = setUp(3, { scanSides: true }, { bases: [A, B, [10, 10]] });
    g.skip();
    g.plan("ana", scan(1, 1));
    g.plan("ben");
    g.plan("cam");
    const [entry] = g.view("ana").mine!.log;
    expect(outcome(g.view("ana"), entry, A)).toMatch(/vaults? above, \d on the line, \d below$/);
    const [on, sides] = [entry[4] as number, entry[5] as [number, number]];
    expect(on + sides[0] + sides[1]).toBe(4);
    for (const v of [game.viewForHost(g.state), g.view("ben")]) expect(JSON.stringify(v)).not.toContain("scan");
  });
});

describe("floating treasure", () => {
  const chest: FloatingChest = { at: CROSS, value: 3 };
  const go = (plans: Record<string, PlanLine[]>, more: Orders = {}, team?: string) =>
    resolveVolley(
      1,
      [fighter("a", A, [], { teamId: team }), fighter("b", B, [], { teamId: team }), fighter("c", [10, 10])],
      plans,
      { chests: [chest], ...more },
    );

  it("pays whoever fires through it alone", () => {
    const r = go({ a: [fire(3, 2)] });
    expect(r.coins).toEqual({ a: 13, b: 10, c: 10 });
    expect(r.claims).toEqual([{ chest, by: ["a"], sunk: false }]);
    expect(go({ a: [scan(3, 2)] })).toMatchObject({ claims: [], coins: { a: 10 } });
    expect(go({ a: [fire(3, 2)] }, { storm: [1, "mirror"] }).claims).toEqual([]);
    expect(go({ a: [fire(3, 2)] }, { storm: [1, "drift", 1, 1] }).claims).toHaveLength(1);
  });

  it("sinks when two rivals hit it, but teammates share it", () => {
    const both = { a: [fire(3, 2)], b: [fire(-1, 1)] };
    expect(go(both)).toMatchObject({ coins: { a: 10, b: 10 }, claims: [{ sunk: true }] });
    expect(go(both, {}, "red")).toMatchObject({ coins: { a: 12, b: 11 }, claims: [{ sunk: false }] });
  });

  it("floats where rivals can reach it, never on a ship or another chest", () => {
    for (let seed = 0; seed < 60; seed++)
      for (const n of [2, 5, 8])
        for (const size of [6, 12]) {
          const rng = mulberry32(seed);
          const bases: Point[] = [];
          while (bases.length < n) bases.push(placeBase(rng, size, bases, []));
          const captains = bases.map((base, i) => ({ group: String(i), base }));
          const chests = floatChests(rng, size, 3, [], captains);
          expect(chests.map((c) => c.value)).toEqual([3, 1, 1]);
          expect(new Set([...bases, ...chests.map((c) => c.at)].map(String)).size).toBe(n + 3);
          expect(chests.flatMap((c) => c.at).every((c) => Math.abs(c) <= size)).toBe(true);
          expect(sidesReaching(chests[0].at, captains)).toBeGreaterThanOrEqual(2);
          for (const c of chests) expect(sidesReaching(c.at, captains)).toBeGreaterThan(0);
          // What's still afloat stays, and only the missing ones come back.
          const next = floatChests(rng, size, 3, chests.slice(0, 2), captains);
          expect(next.slice(0, 2)).toEqual(chests.slice(0, 2));
          expect(next).toHaveLength(3);
        }
    expect(floatChests(mulberry32(1), 12, 0, [], [{ group: "a", base: A }])).toEqual([]);
  });

  it("is replaced next volley once it's gone, and everyone hears who took it", () => {
    const g = setUp(3, { treasure: 1 }, { bases: [A, B, [10, 10]] });
    expect(g.state.chests).toEqual([]);
    g.skip();
    expect(g.state.chests).toHaveLength(1);
    g.state = { ...g.state, chests: [chest] };
    g.plan("ana", fire(3, 2));
    g.plan("ben");
    g.plan("cam");
    expect(g.state.chests).toEqual([]);
    expect(g.view("cam").claims).toEqual([[1, ...CROSS, 3, [0], 0]]);
    expect(claimText(g.view("cam"), g.view("cam").claims[0])).toBe("ana took the 3-coin chest at (−2, 7)");
    expect(outcome(g.view("ana"), g.view("ana").mine!.log[0], A)).toMatch(/^You took the 3-coin chest/);
    g.readyAll();
    expect(g.state.chests).toHaveLength(1);
  });
});

describe("finding a vault", () => {
  /**
   * Every pair of places Ben's vaults could be, given one player's view and nothing else. It plays each pair
   * against the lines the viewer knows about, and keeps those that match what the viewer was told.
   */
  function possible(v: PlayerView, me: string, target: string): [Point, Point][] {
    const base = v.players.find((p) => p.id === me)!.base!;
    const bases = v.players.map((p) => p.base!);
    const targetBase = v.players.find((p) => p.id === target)!.base!;
    const own = v.mine!.vaults;
    const points: Point[] = [];
    for (let x = -v.size; x <= v.size; x++)
      for (let y = -v.size; y <= v.size; y++) if (!bases.some((b) => b[0] === x && b[1] === y)) points.push([x, y]);

    const publicLines = v.scorch
      .filter((s) => String(s.from) !== String(targetBase) && String(s.from) !== String(base))
      .flatMap((s) => s.shots.map(([volley, rise, run, hits]) => ({ volley, from: s.from, rise, run, hits })));
    const fits = (pair: Point[]) =>
      publicLines.every(
        // Take away my own vaults, which I know about. The rest are Ben's.
        (l) => [...pair, ...own].filter((p) => isOnLine(l.from, l, p)).length === l.hits,
      ) &&
      v.mine!.log.every((entry) => {
        const [volley, kind, rise, run] = entry;
        const mine = pair.filter((p) => isOnLine(base, { rise, run }, p));
        if (kind === "scan") return mine.length > 0 === (entry[4] === 1);
        const told = entry[4] as Hit[];
        // Burned means another line that volley went through the very same point.
        const burned = mine.filter((p) => publicLines.some((l) => l.volley === volley && isOnLine(l.from, l, p)));
        return mine.length === told.length && burned.length === told.filter((h) => h[2] === 1).length;
      });
    const out: [Point, Point][] = [];
    for (let i = 0; i < points.length; i++)
      for (let j = i + 1; j < points.length; j++) if (fits([points[i], points[j]])) out.push([points[i], points[j]]);
    return out;
  }

  it("can be done by crossing lines, using only what that player was sent", () => {
    const g = setUp(3, {}, { bases: [A, [11, -9], B] });
    g.hide("ana", [0, 1], [1, 3]);
    g.hide("ben", CROSS, [12, 9]);
    g.hide("cam", [-10, 10], [-9, 3]);

    const inEvery = () => {
      const pairs = possible(g.view("ana"), "ana", "ben");
      const has = (pair: Point[], p: Point) => pair.some((q) => String(q) === String(p));
      expect(pairs.some((pair) => has(pair, CROSS) && has(pair, [12, 9]))).toBe(true); // never rules out the truth
      return pairs[0].filter((p) => pairs.every((pair) => has(pair, p)));
    };
    const volley = (ana: PlanLine[], cam: PlanLine[]) => {
      g.plan("ana", ...ana);
      g.plan("ben");
      g.plan("cam", ...cam);
    };

    // Ana hits Ben: a vault is somewhere on y = 3/2 x + 10.
    volley([fire(3, 2)], []);
    expect(g.view("ana").mine!.log[0][4]).toEqual([["ben", 2, 0]]);
    expect(inEvery()).toEqual([]);
    g.readyAll();
    // She fires it again, and this time it burns: Cam's public line went through the same point.
    volley([fire(3, 2)], [fire(-1, 1)]);
    expect(g.view("ana").mine!.log[1][4]).toEqual([["ben", 0, 1]]);
    expect(inEvery()).toEqual([CROSS]);
  });
});

describe("crossing hints", () => {
  it("mark grid points only", () => {
    // These two meet at (1/2, 1/2).
    expect(
      crossings([
        { from: [0, 0], rise: 1, run: 1 },
        { from: [1, 0], rise: -1, run: 1 },
      ]),
    ).toEqual([]);
    expect(
      crossings([
        { from: [0, 0], rise: 1, run: 1 },
        { from: [2, 0], rise: 1, run: 1 },
      ]),
    ).toEqual([]);
    expect(
      crossings([
        { from: [3, 0], ...VERTICAL },
        { from: [0, -4], rise: 0, run: 1 },
      ]),
    ).toEqual([[3, -4]]);
  });

  it("use hits since the owner last hid, and lines that hit something", () => {
    const g = setUp(3, { intersectionHints: true }, { bases: [A, [11, -9], B] });
    g.hide("ana", [0, 1], [1, 3]);
    g.hide("ben", CROSS, [12, 9]);
    g.hide("cam", [-10, 10], [-9, 3]);
    g.plan("ana", fire(3, 2));
    g.plan("ben");
    g.plan("cam", fire(-1, 1), fire(0, 1));
    expect(g.view("ana").hints).toBe(true);
    // Cam's flat line crosses Ana's at (-22/3, -1): not a grid point, and it missed anyway.
    expect(hintSpots(g.view("ana"), "ana")).toEqual([{ owner: "ben", at: CROSS }]);
    expect(hintSpots(g.view("cam"), "cam")).toEqual([{ owner: "ben", at: CROSS }]);
    expect(hintSpots(g.view("ben"), "ben")).toEqual([]);
    g.state = { ...g.state, players: g.state.players.map((p) => (p.id === "ben" ? { ...p, since: 2 } : p)) };
    expect(hintSpots(g.view("ana"), "ana")).toEqual([]);
  });
});

describe("whole games", () => {
  it(
    "play through with bots, keep every platform rule, and repeat exactly from the same seed",
    { timeout: 30_000 },
    () => {
      for (let seed = 0; seed < 14; seed++) {
        const options = {
          seed,
          players: 2 + (seed % 7),
          config: {
            ruleset: "fleet",
            timer: seed % 2 ? "off" : "120",
            events: seed % 3 ? "random" : "off",
            eventEvery: 1 + (seed % 2),
          },
        };
        expect(playThrough(game, options)).toEqual(playThrough(game, options));
      }
    },
  );

  it("still fit in a message at the largest settings, with everyone firing every line", () => {
    const g = setUp(8, {
      volleys: 10,
      energyPerVolley: 4,
      events: "random",
      eventEvery: 1,
      scanSides: true,
      treasure: 3,
    });
    const slopes = [fire(-5, 6), fire(-6, 5), fire(5, 6), fire(6, 5)];
    let biggest = 0;
    g.skip();
    for (let v = 1; v <= 10; v++) {
      for (const p of g.state.players) g.plan(p.id, ...slopes);
      // As if every line had hit something.
      const logs = Object.fromEntries(
        Object.entries(g.state.logs).map(([id, log]) => [
          id,
          log.map((e) => [e[0], "fire", e[2], e[3], [["abcdefgh", 2, 0]], 1]),
        ]),
      ) as State["logs"];
      g.state = { ...g.state, logs };
      biggest = Math.max(biggest, ...g.state.players.map((p) => JSON.stringify(g.view(p.id)).length));
      if (v < 10) g.skip();
    }
    expect(biggest).toBeGreaterThan(4000);
    expect(biggest).toBeLessThan(7000);
  });
});
