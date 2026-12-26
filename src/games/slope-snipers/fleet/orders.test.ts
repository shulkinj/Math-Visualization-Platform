import { describe, expect, it } from "vitest";
import { isOnLine, lineText, mulberry32, type Direction } from "../../../core/math";
import { defaultsOf } from "../../../core/params";
import type { GameEvent } from "../../../multiplayer/game";
import { equationOf, VERTICAL, type Point } from "../board";
import game from "../index";
import { clueLine, drifted, effectiveLine, makeStorm, ORDER, type StormEntry } from "./events";
import type { Action, PlayerView, State } from "./game";
import { clueLines, crossing, hintSpots } from "./intel";
import { ABSORBED, REFLECTED, resolveVolley, type Fighter, type Move, type PlanLine } from "./rules";

const d = (rise: number, run: number): Direction => ({ rise, run });
const fire = (rise: number, run: number): PlanLine => ({ kind: "fire", rise, run });
const scan = (rise: number, run: number): PlanLine => ({ kind: "scan", rise, run });
const fighter = (id: string, base: Point, vaults: Point[] = [], coins = 10): Fighter => ({ id, base, vaults, coins });
const MIRROR: StormEntry = [1, "mirror"];
const SWAP: StormEntry = [1, "swap"];
const DRIFT: StormEntry = [1, "drift", 3, -2];
const text = (l: { from: Point } & Direction) => lineText(equationOf(l.from, l));

/** Ana at (0, 0) and Cam at (9, 9), whose vault at (2, 4) is on Ana's y = 2x. */
const duel = (coins = 10, vaults: Point[] = [[2, 4]]) => [
  fighter("ana", [0, 0], [], coins),
  fighter("cam", [9, 9], vaults),
];

describe("shields", () => {
  const against = (shield: Direction, coins = 10) =>
    resolveVolley(1, duel(coins), { ana: [fire(2, 1)] }, { shields: { cam: shield } });

  it("absorb a parallel shot: no coins move, and the shooter still hears whose vault it was", () => {
    const r = against(d(2, 1));
    expect(r.coins).toEqual({ ana: 10, cam: 10 });
    expect(r.log.ana[0][4]).toEqual([["cam", 0, ABSORBED]]);
    expect(r).toMatchObject({ absorbed: 1, reflected: 0 });
    expect(r.killcams.cam[0]).toMatchObject({ lost: 0, lines: [{ by: "ana", stopped: ABSORBED }] });
  });

  it("reflect a perpendicular shot: the shooter pays 2, or whatever they have", () => {
    const r = against(d(-1, 2));
    expect(r.coins).toEqual({ ana: 8, cam: 12 });
    expect(r.log.ana[0][4]).toEqual([["cam", -2, REFLECTED]]);
    expect(r.killcams.cam[0]).toMatchObject({ lost: 0, won: 2 });
    expect(r).toMatchObject({ absorbed: 0, reflected: 1 });
    expect(against(d(-1, 2), 1).coins).toEqual({ ana: 0, cam: 11 });
    expect(against(d(-1, 2), 0).coins).toEqual({ ana: 0, cam: 10 });
  });

  it("do nothing to any other slope", () => {
    for (const s of [d(1, 2), d(-2, 1), VERTICAL, d(0, 1)]) expect(against(s).coins).toEqual({ ana: 12, cam: 8 });
  });

  it("don't affect scans", () => {
    for (const s of [d(2, 1), d(-1, 2)]) {
      const r = resolveVolley(1, duel(), { ana: [scan(2, 1)] }, { shields: { cam: s } });
      expect(r.log.ana[0][4]).toBe(1);
      expect(r.coins).toEqual({ ana: 10, cam: 10 });
      expect(r).toMatchObject({ absorbed: 0, reflected: 0 });
    }
  });

  it("charge a reflected shot once, even through both vaults", () => {
    const both = duel(10, [
      [1, 2],
      [2, 4],
    ]);
    const r = resolveVolley(1, both, { ana: [fire(2, 1)] }, { shields: { cam: d(-1, 2) } });
    expect(r.coins).toEqual({ ana: 8, cam: 12 });
    expect(r.reflected).toBe(1);
    expect(r.fired.ana).toEqual([[2, 1, 2]]);
  });

  it("take a stopped shot out of the way, so another shooter gets the coins", () => {
    const r = resolveVolley(
      1,
      [...duel(), fighter("ben", [0, 4])],
      { ana: [fire(2, 1)], ben: [fire(0, 1)] },
      { shields: { cam: d(2, 1) } },
    );
    expect(r.coins).toEqual({ ana: 10, ben: 12, cam: 8 });
    expect(r.killcams.cam[0].burned).toBe(false);
  });

  it("give the same coins whatever order the players are in", () => {
    // Ana has 3 coins, loses 2 from a vault, and has two shots reflected.
    const board = [
      fighter("ana", [0, 0], [[5, 9]], 3),
      fighter("ben", [-4, 9], [[1, 1]]),
      fighter("cam", [9, 9], [[2, 4]]),
    ];
    const go = (f: Fighter[]) =>
      resolveVolley(
        1,
        f,
        { ana: [fire(2, 1), fire(1, 1)], ben: [fire(0, 1)] },
        { shields: { ben: d(-1, 1), cam: d(-1, 2) } },
      ).coins;
    expect(go(board)).toEqual({ ana: 0, ben: 12, cam: 11 });
    expect(go([...board].reverse())).toEqual(go(board));
  });
});

describe("storms", () => {
  const from: Point = [3, 2];

  it("mirror: base and slope both flip", () => {
    const l = effectiveLine(MIRROR, from, d(2, 1));
    expect(l).toEqual({ from: [-3, 2], rise: -2, run: 1 });
    const r = resolveVolley(
      1,
      [fighter("ana", from), fighter("cam", [9, 9], [[-4, 4]])],
      { ana: [fire(2, 1), scan(2, 1)] },
      { storm: MIRROR },
    );
    expect(r.fired.ana).toEqual([[2, 1, 1]]); // told as she chose it
    expect(r.log.ana[1][4]).toBe(1); // scans bend too
    expect(r.coins).toEqual({ ana: 12, cam: 8 });
  });

  it("swap: slope m becomes 1/m", () => {
    expect(effectiveLine(SWAP, from, d(2, 1))).toEqual({ from: [2, 3], rise: 1, run: 2 });
    const at = (storm: StormEntry | null) =>
      resolveVolley(
        1,
        [fighter("ana", from), fighter("cam", [9, 9], [[6, 5]])],
        { ana: [fire(2, 1), scan(2, 1)] },
        { storm },
      );
    expect(at(SWAP).fired.ana[0][2]).toBe(1);
    expect(at(SWAP).log.ana[1][4]).toBe(1);
    expect(at(null).fired.ana[0][2]).toBe(0);
    expect(at(null).log.ana[1][4]).toBe(0);
  });

  it("drift: a clue keeps its slope and gets a new intercept", () => {
    const w = (round: number, phase: string) => ({ storms: [[2, "drift", 3, -2] as StormEntry], round, phase });
    const clue = clueLine(w(2, "report"), 1, [1, 1], d(2, 1));
    expect(text({ from: [1, 1], ...d(2, 1) })).toBe("y = 2x - 1");
    expect(text(clue)).toBe("y = 2x - 9");
    expect(isOnLine(clue.from, clue, [4, -1])).toBe(true);
    expect(drifted([1, 1], [3, -2], 12, [])).toEqual([4, -1]);
    // Announced but not here yet, so nothing has moved. And a shot in the same volley is already up to date.
    expect(text(clueLine(w(2, "plan"), 1, [1, 1], d(2, 1)))).toBe("y = 2x - 1");
    expect(text(clueLine(w(3, "plan"), 1, [1, 1], d(2, 1)))).toBe("y = 2x - 9");
    expect(text(clueLine(w(3, "plan"), 2, [1, 1], d(2, 1)))).toBe("y = 2x - 1");
  });

  it("drift: a vault that would leave the board, or land on a ship, stays put", () => {
    expect(drifted([11, 0], [3, -2], 12, [])).toEqual([11, 0]);
    expect(drifted([0, -11], [3, -2], 12, [])).toEqual([0, -11]);
    expect(drifted([9, -10], [3, -2], 12, [])).toEqual([12, -12]);
    expect(drifted([1, 1], [3, -2], 12, [[4, -1]])).toEqual([1, 1]);
  });

  it("drift between 1 and 3 squares each way, in every direction", () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 500; seed++) {
      const [, , dx, dy] = makeStorm(mulberry32(seed), 1, "drift") as [number, "drift", number, number];
      for (const c of [dx, dy]) expect([1, 2, 3]).toContain(Math.abs(c));
      seen.add(`${dx},${dy}`);
    }
    expect(seen.size).toBe(36);
  });
});

describe("the order of a volley", () => {
  const move = (dx: number, dy: number, vault = 0): Move => ({ vault, dx, dy });

  it("moves vaults first, so a shot finds the new place and not the old one", () => {
    const go = (line: PlanLine) => resolveVolley(1, duel(), { ana: [line] }, { moves: { cam: move(1, -1) } }); // (2, 4) to (3, 3)
    expect(go(fire(1, 1)).fired.ana[0][2]).toBe(1);
    expect(go(fire(2, 1)).fired.ana[0][2]).toBe(0);
    expect(go(fire(1, 1)).vaults.cam).toEqual([[3, 3]]);
    expect(go(fire(1, 1)).moved).toBe(1);
  });

  it("drifts after moving and before shooting", () => {
    // From (12, 4) a drift to the right would be blocked by the edge. Moving left first makes room.
    const r = resolveVolley(
      1,
      duel(10, [[12, 4]]),
      { ana: [fire(1, 6), fire(1, 3)] },
      { moves: { cam: move(-3, 0) }, storm: DRIFT, size: 12 },
    );
    expect(r.vaults.cam).toEqual([[12, 2]]);
    expect(r.fired.ana.map((x) => x[2])).toEqual([1, 0]);
  });

  it("raises this volley's shields before this volley's shots", () => {
    const r = resolveVolley(1, duel(), { ana: [fire(2, 1)] }, { shields: { cam: d(2, 1) } });
    expect(r.coins.cam).toBe(10);
  });

  it("compares a shield with the line after the storm has bent it", () => {
    const board = [fighter("ana", [3, 2]), fighter("cam", [9, 9], [[-4, 4]])];
    const go = (shield: Direction) =>
      resolveVolley(1, board, { ana: [fire(2, 1)] }, { shields: { cam: shield }, storm: MIRROR });
    expect(go(d(-2, 1)).absorbed).toBe(1);
    expect(go(d(1, 2)).reflected).toBe(1);
    expect(go(d(2, 1)).coins).toEqual({ ana: 12, cam: 8 });
  });

  it("is written down for students, in seven steps", () => {
    expect(ORDER).toHaveLength(7);
  });
});

// ---------- In a running game ----------

const A: Point = [-8, -2];
const B: Point = [6, -1];
const CROSS: Point = [-2, 7]; // on Ana's 3/2 and Ben's −1

function setUp(config: object = {}) {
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
    players: ["ana", "ben", "cam"].map((id) => ({ id, name: id })),
    now: 0,
    rng: mulberry32(3),
  }) as State;
  const bases: Point[] = [A, B, [10, 10]];
  state = { ...state, players: state.players.map((p, i) => ({ ...p, base: bases[i] })) };
  const send = (e: GameEvent<Action>) => (state = game.reduce(state, e, { now: 0, rng: mulberry32(0) }).state as State);
  const act = (playerId: string, a: object) =>
    send({ type: "action", playerId, action: game.parseAction({ round: state.round, lock: true, ...a }) as Action });
  const vaults: [string, Point[]][] = [
    ["ana", [[0, 1], [1, 0]]], // prettier-ignore
    ["ben", [CROSS, [12, 9]]],
    ["cam", [[-10, 10], [-9, 3]]], // prettier-ignore
  ];
  for (const [id, v] of vaults) act(id, { type: "hide", vaults: v });
  if (state.phase !== "plan") throw new Error("Someone's vaults were refused");
  return {
    get state() {
      return state;
    },
    plan: (id: string, plan: PlanLine[], more: { move?: Move; shield?: Direction; lock?: boolean } = {}) =>
      act(id, { type: "plan", plan, ...more }),
    ready: () => ["ana", "ben", "cam"].forEach((id) => act(id, { type: "ready" })),
    choose: (storm: unknown) => send({ type: "host", command: "choose", choice: { storm } }),
    view: (id: string) => game.viewForPlayer(state, id) as PlayerView,
    host: () => game.viewForHost(state),
    coins: () => state.players.map((p) => p.coins),
    at: (id: string) => state.players.find((p) => p.id === id)!.vaults,
  };
}

describe("spending energy", () => {
  it("costs 2 to move and 1 to shield, from the same 3", () => {
    const g = setUp();
    const none = g.state;
    g.plan("ben", [fire(1, 1), fire(1, 2)], { move: { vault: 1, dx: -1, dy: 0 } });
    g.plan("ben", [fire(1, 1)], { move: { vault: 1, dx: -4, dy: -1 }, shield: d(1, 1) });
    g.plan("ben", [fire(1, 1), fire(1, 2), fire(1, 3)], { shield: d(1, 1) });
    expect(g.state).toBe(none);
    g.plan("ben", [fire(1, 1), fire(1, 2)], { shield: d(4, 2) });
    expect(g.state.done).toEqual(["ben"]);
    expect(g.state.shields.ben).toEqual(d(2, 1));
  });

  it("refuses moves too far, off the board, onto a base or the other vault, or out of every rival's reach", () => {
    const g = setUp({ relocateRange: 3 });
    const none = g.state;
    const move = (vault: number, dx: number, dy: number) => g.plan("ben", [], { move: { vault, dx, dy } });
    move(0, 4, 0); // too far
    move(1, 1, 0); // off the board
    move(0, 0, 0); // nowhere
    move(2, 1, 0); // no such vault
    move(1, -2, 1); // Cam's base
    move(0, 1, 0); // (-1, 7): no rival has a slope that reaches it
    expect(g.state).toBe(none);
    move(0, 0, -3); // (-2, 4), slope 1 from Ana
    expect(g.state.moves.ben).toEqual({ vault: 0, dx: 0, dy: -3 });
  });

  it("turns away nonsense from a browser", () => {
    const parse = (more: object) => game.parseAction({ type: "plan", round: 1, plan: [], lock: true, ...more });
    expect(parse({})).not.toBeNull();
    for (const bad of [
      { move: null },
      { move: { vault: 0, dx: 0.5, dy: 1 } },
      { move: { vault: "0", dx: 1, dy: 1 } },
      { shield: 2 },
      { shield: d(7, 1) },
      { shield: d(1, -1) },
    ])
      expect(parse(bad), JSON.stringify(bad)).toBeNull();
  });
});

describe("who learns what", () => {
  const everyoneBut = (g: ReturnType<typeof setUp>, id: string) =>
    JSON.stringify([g.host(), ...["ana", "ben", "cam"].filter((x) => x !== id).map(g.view)]);

  it("keeps a move and a shield private, through the report", () => {
    const run = (more: object) => {
      const g = setUp({ announceMoves: false });
      const seen: string[] = [];
      g.plan("ben", [], { ...more, lock: false });
      seen.push(everyoneBut(g, "ben"));
      g.plan("ben", [], more);
      seen.push(everyoneBut(g, "ben"));
      g.plan("cam", [scan(1, 1)]);
      g.plan("ana", [fire(0, 1)]); // misses everything of Ben's
      seen.push(everyoneBut(g, "ben"));
      return seen;
    };
    const quiet = run({});
    expect(run({ move: { vault: 0, dx: 0, dy: -3 } })).toEqual(quiet);
    expect(run({ shield: d(5, 6) })).toEqual(quiet);
  });

  it("tells the class only how many vaults moved, and only if that's on", () => {
    for (const announceMoves of [true, false]) {
      const g = setUp({ announceMoves });
      g.plan("ben", [], { move: { vault: 0, dx: 0, dy: -3 } });
      g.plan("cam", []);
      g.plan("ana", []);
      expect(g.host()).toMatchObject({ bulletins: [[1, announceMoves ? 1 : null, 0, 0]] });
      expect(g.at("ben")[0]).toEqual([-2, 4]);
      expect(g.view("ben").mine).toMatchObject({ was: [CROSS, [12, 9]], move: { vault: 0, dx: 0, dy: -3 } });
      expect(g.view("ana").mine!.was).toBeUndefined();
    }
  });

  it("tells the shooter their shot was stopped, and everyone else only the total", () => {
    const g = setUp();
    g.plan("ben", [], { shield: d(3, 2) });
    g.plan("cam", []);
    g.plan("ana", [fire(3, 2)]);
    expect(g.view("ana").mine!.log[0][4]).toEqual([["ben", 0, ABSORBED]]);
    expect(g.host()).toMatchObject({ bulletins: [[1, 0, 1, 0]] });
    expect(JSON.stringify([g.host(), g.view("cam"), g.view("ana")])).not.toContain('"shield"');
    expect(g.coins()).toEqual([10, 10, 10]);
  });

  it("clears last volley's orders when the next one starts", () => {
    const g = setUp();
    g.plan("ben", [], { shield: d(3, 2) });
    g.plan("cam", []);
    g.plan("ana", []);
    g.ready();
    expect(g.view("ben").mine!.shield).toBeUndefined();
    g.plan("ben", []);
    g.plan("cam", []);
    g.plan("ana", [fire(3, 2)]);
    expect(g.coins()).toEqual([12, 8, 10]);
  });
});

describe("starting storms", () => {
  const passVolley = (g: ReturnType<typeof setUp>) => {
    for (const id of ["ana", "ben", "cam"]) g.plan(id, []);
    g.ready();
  };

  it("at random: every few volleys, announced at the start of planning, one at a time", () => {
    const g = setUp({ events: "random", eventEvery: 2, volleys: 7 });
    for (let v = 1; v <= 6; v++) {
      expect(g.state).toMatchObject({ phase: "plan", round: v });
      expect((g.host() as PlayerView).storms.some((e) => e[0] === v)).toBe(v % 2 === 0);
      passVolley(g);
    }
    expect(g.state.storms.map((e) => e[0])).toEqual([2, 4, 6]);
  });

  it("at random: only the kinds that are switched on", () => {
    const g = setUp({ events: "random", eventEvery: 1, eventMirror: false, eventDrift: false });
    for (let v = 0; v < 4; v++) passVolley(g);
    expect(new Set(g.state.storms.map((e) => e[1]))).toEqual(new Set(["swap"]));
    expect(setUp({ events: "random", eventEvery: 1, eventMirror: false, eventDrift: false, eventSwap: false }).state.storms).toEqual([]); // prettier-ignore
  });

  it("by the teacher: at once, unless someone has already locked in", () => {
    const g = setUp({ events: "host" });
    g.choose("mirror");
    expect(g.state.storms).toEqual([[1, "mirror"]]);
    g.choose("swap"); // one per volley, so this one waits
    expect(g.state).toMatchObject({ storms: [[1, "mirror"]], nextStorm: "swap" });
    passVolley(g);
    expect(g.state).toMatchObject({ nextStorm: null });
    expect(g.state.storms[1]).toEqual([2, "swap"]);
    passVolley(g);
    g.plan("ana", []);
    g.choose("drift");
    expect(g.state.storms).toHaveLength(2);
    g.choose(null);
    expect(g.state.nextStorm).toBeNull();
  });

  it("by the teacher: ignores anything else, and does nothing when that's off", () => {
    for (const events of ["off", "random"]) {
      const g = setUp({ events });
      const before = g.state;
      g.choose("mirror");
      expect(g.state).toBe(before);
    }
    const g = setUp({ events: "host", eventSwap: false });
    const before = g.state;
    for (const bad of ["swap", "tornado", undefined, 3]) g.choose(bad);
    expect(g.state).toBe(before);
  });

  it("moves everyone's vaults in a drift, and shows each owner where theirs were", () => {
    const g = setUp({ events: "host", eventMirror: false });
    g.choose("drift");
    const [, , dx, dy] = g.state.storms[0] as [number, "drift", number, number];
    for (const id of ["ana", "ben", "cam"]) g.plan(id, []);
    expect(g.at("ben")[0]).toEqual([CROSS[0] + dx, CROSS[1] + dy]);
    expect(g.view("ben").mine!.was![0]).toEqual(CROSS);
    expect(JSON.stringify([g.host(), g.view("ana")])).not.toContain(JSON.stringify(g.at("ben")).slice(1, -1));
  });

  it("carries crossing hints along with a drift, once it has happened", () => {
    const g = setUp({ events: "host", intersectionHints: true });
    // Ana's 3/2 and Cam's 1/4 meet at Ben's vault.
    g.plan("ben", []);
    g.plan("ana", [fire(3, 2)]);
    g.plan("cam", [fire(1, 4)]);
    const spots = () => hintSpots(g.view("ana"), "ana");
    expect(spots()).toEqual([{ owner: "ben", at: CROSS }]);
    g.ready();
    g.choose("drift");
    expect(spots()).toEqual([{ owner: "ben", at: CROSS }]);
    for (const id of ["ana", "ben", "cam"]) g.plan(id, []);
    expect(spots()).toEqual([{ owner: "ben", at: g.at("ben")[0] }]);
    expect(g.at("ben")[0]).not.toEqual(CROSS);
  });
});

describe("clues for the crossing tool", () => {
  it("lists lines that found something, and the vault is where they cross", () => {
    const g = setUp();
    g.plan("ben", []);
    g.plan("ana", [fire(3, 2), scan(3, 1), fire(-5, 1)]); // only the first finds anything
    g.plan("cam", [fire(1, 4), fire(1, 1)]);
    const clues = clueLines(g.view("ana"), "ana");
    expect(clues.map((c) => c.what)).toContain("you hit ben");
    expect(clues.map((c) => c.what)).toContain("cam hit");
    const [mine, theirs] = ["y = 3/2 x + 10", "cam"].map((k) =>
      clues.find((c) => c.key === k || c.what.startsWith(k))!,
    );
    expect(crossing(mine.line, theirs.line)).toEqual(CROSS);
  });

  it("doesn't take a ship's old place for a crossing after a drift", () => {
    const g = setUp({ events: "host", intersectionHints: true });
    // Both of Ana's own lines hit Ben. They meet at her base, which tells her nothing, before or after a drift.
    g.plan("ana", [fire(3, 2)]);
    g.plan("ben", []);
    g.plan("cam", []);
    g.ready();
    g.choose("drift");
    for (const id of ["ana", "ben", "cam"]) g.plan(id, []);
    expect(hintSpots(g.view("ana"), "ana")).toEqual([]);
  });
});
