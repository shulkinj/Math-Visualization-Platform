import { describe, expect, it } from "vitest";
import { mulberry32, pick, streamFor } from "../../core/math";
import { defaultsOf } from "../../core/params";
import type { GameEvent } from "../../multiplayer/game";
import { LIMITS } from "../../multiplayer/protocol";
import { findLeak } from "../../multiplayer/testing/leaks";
import { playThrough } from "../../multiplayer/testing/playthrough";
import { sample } from "../../core/engine3d";
import { MOVES } from "./board";
import { DIFFICULTIES, LIBRARY } from "./boards";
import { chooseAction } from "./bots";
import game from "./index";
import {
  type Action,
  type Choice,
  IDLE_MS,
  MEET_MS,
  parseAction,
  parseChoice,
  puzzleFor,
  VOTE_MS,
  watchMs,
} from "./rules";
import { isRoute, play } from "./run";
import { boardScene, runTimeline } from "./scene";
import { pointsFor, teamOf } from "./state";

class Table {
  now = 0;
  state;
  constructor(players = 4, config: object = {}, seed = 1) {
    this.state = game.init({
      config: { ...defaultsOf(game.config), ...config } as never,
      players: Array.from({ length: players }, (_, i) => ({ id: `p${i + 1}`, name: `Name ${i + 1}` })),
      now: 0,
      rng: streamFor("init", seed),
    });
  }
  send(e: GameEvent<Action>) {
    this.state = game.reduce(this.state, e, { now: this.now, rng: () => 0 }).state;
    return this;
  }
  act(playerId: string, action: Action) {
    return this.send({ type: "action", playerId, action });
  }
  wait(ms: number) {
    this.now += ms;
    return this.send({ type: "tick" });
  }
  skip() {
    return this.send({ type: "host", command: "skip" });
  }
  choose(choice: Choice) {
    return this.send({ type: "host", command: "choose", choice });
  }
  team(id = "p1") {
    return teamOf(this.state, id)!;
  }
  view(id = "p1") {
    return game.viewForPlayer(this.state, id);
  }
  /** Sets every block's route, by whoever may. */
  plan(routes: readonly string[], id = "p1") {
    routes.forEach((route, block) => {
      const by = this.team(id).owners[block] ?? id;
      this.act(by, { type: "route", round: this.state.round, block, route });
    });
    return this;
  }
  run(id = "p1") {
    for (const m of this.team(id).members) this.act(m, { type: "run", round: this.state.round, on: true });
    return this;
  }
  watch(id = "p1") {
    return this.wait(watchMs(this.team(id).running!.run));
  }
}
const solo = (config: object = {}, seed = 1) => new Table(1, { mode: "clockwork", minutes: 0, ...config }, seed);

describe("teams", () => {
  it("have a place for everyone, up to a class of 40, all on one board", () => {
    for (const [n, teamSize, blocks] of [
      [1, "4", 4],
      [5, "4", 4],
      [7, "3", 3],
      [30, "2", 4],
      [40, "4", 4],
    ] as const) {
      const t = new Table(n, { teamSize });
      expect(t.state.teams.flatMap((x) => x.members)).toHaveLength(n);
      for (const x of t.state.teams) {
        expect(x.owners).toHaveLength(blocks);
        const each = x.members.map((m) => x.owners.filter((o) => o === m).length);
        expect(new Set(each).size).toBe(1);
        expect(each[0]).toBeGreaterThan(0);
      }
    }
    expect(new Table(40, { mode: "clockwork" }).state.teams).toHaveLength(40);
  });

  it("meet first, unless there's nobody to find", () => {
    const t = new Table(8);
    expect(t.state.phase).toBe("meet");
    expect(t.wait(MEET_MS).state.phase).toBe("play");
    expect(new Table(4).state.phase).toBe("play");
    expect(solo().state.phase).toBe("play");
  });

  it("stay the same or change every round, as the teacher likes", () => {
    const teams = (t: Table) => t.state.teams.map((x) => [...x.members].sort().join());
    const same = new Table(16).skip();
    const before = teams(same);
    expect(teams(same.choose({ do: "endRound" }).choose({ do: "next" }))).toEqual(before);
    expect(same.state.phase).toBe("play");
    const mixed = new Table(16, { mix: true }).skip().choose({ do: "endRound" }).choose({ do: "next" });
    expect(mixed.state.phase).toBe("meet");
    const met = new Set(new Table(16, { mix: true }).state.teams.flatMap((x) => x.members.flatMap((a) => x.members.map((b) => a + b)))); // prettier-ignore
    expect(mixed.state.teams.every((x) => x.members.every((a) => x.members.every((b) => a === b || !met.has(a + b))))).toBe(true); // prettier-ignore
  });

  it("find room for a late student, and free the blocks of one who leaves", () => {
    const t = new Table(7).skip();
    t.send({ type: "join", player: { id: "new", name: "New" }, back: false });
    expect(t.team("new").members).toHaveLength(4);
    expect(t.team("new").owners).toContain("new");
    t.send({ type: "join", player: { id: "ninth", name: "Ninth" }, back: false });
    expect(t.team("ninth").members).toEqual(["ninth"]);
    t.send({ type: "leave", playerId: "new", gone: true });
    expect(t.state.teams.flatMap((x) => x.owners)).not.toContain("new");
    t.skip().choose({ do: "endRound" });
    // Nobody is left on their own if there's a team with room.
    if (t.state.phase === "show") t.choose({ do: "next" });
    expect(t.state.teams.map((x) => x.members.length).sort()).toEqual([4, 4]);
  });
});

describe("planning", () => {
  it("lets each student change only their own block", () => {
    const t = new Table(4);
    const [mine, theirs] = [t.team().owners.indexOf("p1"), t.team().owners.indexOf("p2")];
    const route = (block: number) => MOVES.slice(0, 4).find((m) => isRoute(t.state.puzzle, block, m))!;
    t.act("p1", { type: "route", round: 1, block: mine, route: route(mine) });
    t.act("p1", { type: "route", round: 1, block: theirs, route: route(theirs) });
    expect(t.team().routes[mine]).toBe(route(mine));
    expect(t.team().routes[theirs]).toBe("");
    expect(t.view("p2").team!.routes).toEqual(t.team().routes);
  });

  it("opens a block to the team when its owner has gone quiet or dropped off, and gives it back", () => {
    const t = new Table(4);
    const block = t.team().owners.indexOf("p2");
    const mine = () => t.view("p1").team!.blocks[block].mine;
    expect(mine()).toBe(false);
    t.send({ type: "leave", playerId: "p2", gone: false });
    expect(mine()).toBe(true);
    t.send({ type: "join", player: { id: "p2", name: "Name 2" }, back: true });
    expect(mine()).toBe(false);
    t.wait(IDLE_MS);
    expect(mine()).toBe(true);
    t.act("p2", { type: "route", round: 1, block, route: "-" });
    expect(mine()).toBe(false);
  });

  it("refuses routes off the board, past home, for another round, or during a run", () => {
    const t = solo();
    const { answer } = t.state.puzzle;
    t.act("p1", { type: "route", round: 2, block: 0, route: answer[0] });
    t.act("p1", { type: "route", round: 1, block: 0, route: answer[0] + "-" });
    t.act("p1", { type: "route", round: 1, block: 3, route: "-" });
    expect(t.team().routes).toEqual([""]);
    t.plan(answer).run();
    t.act("p1", { type: "route", round: 1, block: 0, route: "-" });
    expect(t.team().routes).toEqual(answer);
  });
});

describe("running", () => {
  const four = () => {
    const t = new Table(4);
    return t.plan(t.state.puzzle.answer);
  };
  it("starts when everyone agrees, or a little after the first one asks", () => {
    const t = four().act("p1", { type: "run", round: 1, on: true });
    expect([t.team().running, t.view("p2").team!.asked]).toEqual([null, true]);
    for (const p of ["p2", "p3", "p4"]) t.act(p, { type: "run", round: 1, on: true });
    expect(t.team().running!.run.done).toBe(true);
    const u = four().act("p1", { type: "run", round: 1, on: true });
    expect(u.wait(VOTE_MS - 1).team().running).toBeNull();
    expect(u.wait(1).team().running).not.toBeNull();
  });

  it("doesn't wait for anyone who isn't there, and stops if a route changes", () => {
    const t = four();
    t.send({ type: "leave", playerId: "p2", gone: false });
    for (const p of ["p1", "p3", "p4"]) t.act(p, { type: "run", round: 1, on: true });
    expect(t.team().running).not.toBeNull();
    const u = four().act("p1", { type: "run", round: 1, on: true });
    u.act("p2", { type: "route", round: 1, block: u.team().owners.indexOf("p2"), route: "" });
    expect(u.wait(VOTE_MS).team().running).toBeNull();
    const w = four().act("p1", { type: "run", round: 1, on: true }).act("p1", { type: "run", round: 1, on: false });
    expect(w.wait(VOTE_MS).team().running).toBeNull();
  });

  it("scores the fewest turns, less a point for each extra turn and each bump", () => {
    expect([pointsFor(8, 8, 0), pointsFor(10, 8, 1), pointsFor(8, 8, 9), pointsFor(24, 8, 9)]).toEqual([10, 7, 7, 4]);
    const t = four().run();
    expect(t.view().team!.points).toBe(0);
    t.watch();
    // That's the best there is, and theirs is the only team, so the round is over.
    expect(t.state.phase).toBe("show");
    expect(game.scores(t.state)).toEqual({ p1: 10, p2: 10, p3: 10, p4: 10 });
  });

  it("counts a bump once it's been seen, and lets them go for more", () => {
    const t = solo();
    const p = t.state.puzzle;
    // A route with a bump in it.
    const rng = mulberry32(1);
    let bad = "";
    while (!play(p, [bad]).bumped.length) {
      const next = pick(rng, MOVES.filter((m) => isRoute(p, 0, bad + m))); // prettier-ignore
      bad = next && bad.length < 20 ? bad + next : "";
    }
    t.plan([bad]).run().watch();
    expect(t.view().team).toMatchObject({ bumps: 1, runs: 1, turns: null });
    // Home, but slowly.
    const slow = `${p.answer[0]}`;
    const loop = p.loops[0].route.length;
    const late = "-".repeat(loop) + slow;
    if (play(p, [late]).done) {
      t.plan([late]).run().watch();
      expect(t.view()).toMatchObject({ best: p.best, team: { turns: p.best + loop, done: false } });
    }
    t.plan(p.answer).run().watch();
    expect(t.state.phase).toBe("show");
    expect(game.scores(t.state)).toEqual({ p1: 9 });
  });

  it("gives a point for each block home to a team that runs out of time", () => {
    const t = new Table(4, { minutes: 5 });
    const { answer } = t.state.puzzle;
    const alone = answer.findIndex((r, i) => play(t.state.puzzle, answer.map((_, j) => (i === j ? r : ""))).home.length); // prettier-ignore
    if (alone >= 0) t.plan(answer.map((r, i) => (i === alone ? r : ""))).run();
    expect(t.wait(5 * 60_000).state.phase).toBe("show");
    expect(game.scores(t.state).p1).toBe(alone >= 0 ? 1 : 0);
  });
});

describe("a round", () => {
  it("ends when every team is happy, without waiting for one nobody is at", () => {
    const t = new Table(8).skip();
    const other = t.state.teams.find((x) => !x.members.includes("p1"))!.members;
    t.plan(t.state.puzzle.answer).run().watch();
    expect(t.state.phase).toBe("play");
    expect(t.view().waiting).toBe(1);
    for (const playerId of other) t.send({ type: "leave", playerId, gone: false });
    expect(t.state.phase).toBe("show");
  });

  it("isn't held up by a student who does nothing", () => {
    const t = new Table(4);
    t.wait(IDLE_MS - 1000);
    for (const p of ["p1", "p2", "p3"]) t.act(p, { type: "run", round: 1, on: false });
    t.wait(1000);
    t.state.puzzle.answer.forEach((route, block) => {
      const owner = t.team().owners[block]!;
      t.act(owner === "p4" ? "p1" : owner, { type: "route", round: 1, block, route });
    });
    for (const p of ["p1", "p2", "p3"]) t.act(p, { type: "run", round: 1, on: true });
    expect(t.watch().state.phase).toBe("show");
  });

  it("keeps the answer to itself until the round is over and someone asks", () => {
    const t = new Table(4);
    const { answer } = t.state.puzzle;
    const secret = JSON.stringify(answer).slice(1, -1);
    const seen = () => JSON.stringify([t.view(), game.viewForHost(t.state)]);
    expect(seen()).not.toContain(secret);
    expect(seen()).not.toMatch(/"best":\d/);
    t.choose({ do: "answer", on: true }).choose({ do: "endRound" });
    expect(seen()).not.toContain(secret);
    t.act("p1", { type: "answer", round: 1 });
    expect(seen()).not.toContain(secret);
    expect(t.choose({ do: "answer", on: true }).view().outcome!.answer).toEqual(answer);
  });

  it("lets someone on their own go at their own speed", () => {
    const t = solo({ rounds: 2 }).wait(3_600_000);
    expect(t.state.phase).toBe("play");
    t.plan(t.state.puzzle.answer).run().watch();
    expect(t.view().outcome!.best).toBe(t.state.puzzle.best);
    t.act("p1", { type: "next", round: 1 });
    expect([t.state.round, t.state.phase]).toEqual([2, "play"]);
    t.skip().act("p1", { type: "answer", round: 2 });
    expect(t.view().outcome!.answer).not.toBeNull();
    expect(game.isFinished(t.act("p1", { type: "next", round: 2 }).state)).toBe(true);
  });

  it("never brings back a board, and gets harder on the way", () => {
    for (const mode of ["convoy", "clockwork"] as const)
      for (const difficulty of ["climb", ...DIFFICULTIES] as const)
        for (let seed = 0; seed < 20; seed++) {
          const s = { mode, difficulty, rounds: 6, teamSize: 4, mix: false, roundMs: null } as const;
          const ids = [1, 2, 3, 4, 5, 6].map((r) => puzzleFor(s, r, seed).id);
          expect(new Set(ids).size).toBe(6);
          if (difficulty === "climb") expect([ids[0], ids[5]].map((x) => x.split("-")[1])).toEqual(["easy", "hard"]);
        }
  });
});

describe("the platform", () => {
  it.each([
    [1, { mode: "clockwork" }],
    [1, {}],
    [2, { teamSize: "2" }],
    [7, { teamSize: "3", mix: true }],
    [17, {}],
    [40, { mode: "clockwork", rounds: 2 }],
    [40, { rounds: 2 }],
  ])("plays through with %i players and %o", (players, config) => {
    const r = playThrough(game, { seed: 5, players, config, maxSteps: 20_000 });
    expect(r.biggestView).toBeLessThan(LIMITS.messageBytes / 2);
    if (players < 40) expect(Math.max(...Object.values(r.scores))).toBeGreaterThan(5);
  }, 60_000); // prettier-ignore

  it("survives a chaotic class: drops, late students, junk and an impatient teacher", () => {
    for (let seed = 0; seed < 12; seed++) {
      const rng = mulberry32(seed);
      const players = 1 + Math.floor(rng() * 14);
      const t = new Table(players, { mode: pick(rng, ["convoy", "clockwork"]), mix: rng() < 0.5, teamSize: pick(rng, ["2", "3", "4"]), rounds: 3 }, seed); // prettier-ignore
      const ids = t.state.players.map((p) => p.id);
      for (let i = 0; i < 1500 && !game.isFinished(t.state); i++) {
        const id = pick(rng, ids);
        const n = rng();
        if (n < 0.5) {
          const known = t.state.players.find((p) => p.id === id)!;
          const a = known.gone || known.away ? null : chooseAction(t.view(id), rng);
          if (a) t.act(id, a);
        } else if (n < 0.6) {
          const junk = { type: pick(rng, ["route", "run", "done", "next", "answer", "x"]), round: pick(rng, [t.state.round, 0, 99, -1, "1"]), block: pick(rng, [0, 1, 3, 4, 50, null]), route: pick(rng, ["", "nnnn", "-", "zz", "e".repeat(30), 5]), on: pick(rng, [true, false, 1]) }; // prettier-ignore
          const a = parseAction(junk);
          if (a) t.act(id, a);
        } else if (n < 0.63) t.send({ type: "leave", playerId: id, gone: rng() < 0.3 });
        else if (n < 0.68) t.send({ type: "join", player: { id, name: id }, back: true });
        else if (n < 0.685 && ids.length < 20) {
          ids.push(`late${ids.length}`);
          t.send({ type: "join", player: { id: ids.at(-1)!, name: ids.at(-1)! }, back: false });
        } else if (n < 0.69)
          t.choose(pick(rng, [{ do: "endRound" }, { do: "next" }, { do: "calm", on: true }, { do: "answer", on: true }])); // prettier-ignore
        else t.wait(rng() * 4000);

        const { teams, players: all, puzzle, phase } = t.state;
        const seated = teams.flatMap((x) => x.members);
        expect(new Set(seated).size).toBe(seated.length);
        if (phase === "play" || phase === "meet")
          expect([...seated].sort()).toEqual(all.filter((p) => !p.gone).map((p) => p.id).sort()); // prettier-ignore
        for (const x of teams) {
          expect(x.owners.every((o) => o === null || x.members.includes(o))).toBe(true);
          expect(x.routes.every((r, b) => isRoute(puzzle, b, r))).toBe(true);
          if (x.finish) expect(x.finish.turns).toBeGreaterThanOrEqual(puzzle.best);
        }
        if (i % 25) continue;
        for (const viewer of [null, ...seated]) {
          const view = JSON.stringify(viewer === null ? game.viewForHost(t.state) : t.view(viewer));
          expect(findLeak(game, t.state, seated, viewer, view)).toBeNull();
        }
      }
    }
  }, 60_000);

  it("ignores messages that make no sense", () => {
    for (const x of [
      null,
      1,
      "run",
      {},
      { type: "run" },
      { type: "run", round: 1 },
      { type: "route", round: 1, block: 0, route: "nnx" },
      { type: "route", round: 1, block: -1, route: "n" },
    ])
      // prettier-ignore
      expect(parseAction(x)).toBeNull();
    for (const x of [null, {}, { do: "calm" }, { do: "move" }]) expect(parseChoice(x)).toBeNull();
  });
});

describe("what's drawn", () => {
  it("animates every run from its start to where the scene says it ended", () => {
    for (const library of Object.values(LIBRARY))
      for (const d of DIFFICULTIES)
        for (const p of library[d]) {
          const run = play(p, p.answer);
          const tl = runTimeline(p, run);
          expect(tl.duration * 1000).toBeCloseTo(watchMs(run), 5);
          expect(tl.cues.filter((c) => c.name === "dock")).toHaveLength(p.blocks.length);
          const end = sample(tl, tl.duration).overrides;
          const scene = boardScene({ board: p, routes: p.answer, turn: p.best + 1 });
          p.blocks.forEach((_, i) => {
            expect(end.get(`block${i}`)!.opacity).toBe(0);
            expect(scene.find((e) => e.id === `block${i}`)!.material!.opacity).toBe(0);
          });
          p.loops.forEach((_, i) => {
            const id = `block${p.blocks.length + i}`;
            const at = boardScene({ board: p, routes: p.answer, turn: p.best }).find((e) => e.id === id)!.transform!.position!; // prettier-ignore
            end.get(id)?.position?.forEach((n, k) => expect(n).toBeCloseTo(at[k], 5));
          });
        }
  });
});
