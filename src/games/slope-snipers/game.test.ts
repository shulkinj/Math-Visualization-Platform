import { barrageLength, passes, startOf } from "./barrage";
import { clipLine } from "../../components/board";
import { describe, expect, it } from "vitest";
import { lineText, mulberry32, P, parseLine } from "../../core/math";
import { defaultsOf } from "../../core/params";
import type { GameEvent } from "../../multiplayer/game";
import { playThrough } from "../../multiplayer/testing/playthrough";
import {
  boardProblem,
  DIRECTIONS,
  equationOf,
  goodLineCounts,
  goodLines,
  isAllowed,
  makeBoard,
  VERTICAL,
  type Point,
  type Target,
} from "./board";
import { resolveShots, type Action, type State } from "./classic";
import game from "./index";

const names = ["Ana", "Ben", "Cam", "Dee", "Eli", "Flo"];
const players = (n: number) => names.slice(0, n).map((name) => ({ id: name.toLowerCase(), name }));

function setUp(n: number, config: { rounds?: number; timer?: "off" | "60"; tutorial?: boolean } = {}, seed = 7) {
  let state: State = game.init({
    config: { ...defaultsOf(game.config), rounds: 3, timer: "off", tutorial: false, ...config },
    players: players(n),
    now: 0,
    rng: mulberry32(seed),
  }) as State;
  const send = (event: GameEvent<Action>, now = 0) => {
    state = game.reduce(state, event, { now, rng: mulberry32(0) }).state as State;
    return state;
  };
  const act = (playerId: string, action: Action, now = 0) => send({ type: "action", playerId, action }, now);
  const lock = (id: string, rise: number, run: number, now = 0) =>
    act(id, { type: "lock", round: state.round, rise, run }, now);
  return {
    get state() {
      return state;
    },
    send,
    act,
    lock,
  };
}

describe("boards", () => {
  it("keep every promise for seeds 0 to 500 and 2 to 6 players", () => {
    for (let count = 2; count <= 6; count++)
      for (let seed = 0; seed <= 500; seed++) {
        const board = makeBoard(mulberry32(seed), count);
        const where = `seed ${seed}, ${count} players`;
        // Checked here from scratch, not only with the generator's own check.
        const points = [...board.bases, ...board.targets.map((t) => t.at)];
        expect(new Set(points.map(String)).size, where).toBe(points.length);
        expect(
          points.flat().every((c) => Number.isInteger(c) && Math.abs(c) <= 10),
          where,
        ).toBe(true);
        for (const base of board.bases) {
          const best = Math.max(
            ...DIRECTIONS.map((d) => resolveShots({ a: base }, board.targets, { a: d })[0].won.length),
          );
          expect(best, where).toBeGreaterThanOrEqual(3);
        }
        const counts = goodLineCounts(board);
        expect(
          counts.some((n) => n >= 2),
          where,
        ).toBe(true);
        expect(counts.includes(0), where).toBe(true);
        expect(
          board.targets.some((t) => t.value === 2),
          where,
        ).toBe(true);
        expect(boardProblem(board), where).toBeNull();
      }
  });

  it("are the same for the same seed", () => {
    expect(makeBoard(mulberry32(5), 6)).toEqual(makeBoard(mulberry32(5), 6));
    expect(makeBoard(mulberry32(5), 6)).not.toEqual(makeBoard(mulberry32(6), 6));
  });

  it("still work for a pod that has shrunk to one", () => {
    const board = makeBoard(mulberry32(1), 1);
    expect(goodLines(board.bases[0], board.targets).length).toBeGreaterThan(0);
  });
});

describe("scoring", () => {
  const t = (x: number, y: number, value: 1 | 2 = 1): Target => ({ at: [x, y], value });
  const bases: Record<string, Point> = { a: [0, 0], b: [4, 0] };

  it("gives a target to the only line that hits it, golden ones for 2", () => {
    const [a] = resolveShots(bases, [t(1, 1), t(-2, -2, 2), t(5, 4)], { a: { rise: 1, run: 1 } });
    expect(a).toMatchObject({ won: [0, 1], lost: [], combo: false, points: 3 });
  });

  it("destroys a target that two lines hit", () => {
    const shots = resolveShots(bases, [t(2, 2, 2), t(3, 3)], { a: { rise: 1, run: 1 }, b: { rise: -1, run: 1 } });
    expect(shots.map((s) => [s.won, s.lost, s.points])).toEqual([
      [[1], [0], 1],
      [[], [0], 0],
    ]);
  });

  it("adds 2 for three or more, counting only targets nobody else hit", () => {
    const targets = [t(1, 1), t(2, 2), t(3, 3)];
    expect(resolveShots(bases, targets, { a: { rise: 1, run: 1 } })[0]).toMatchObject({ combo: true, points: 5 });
    const [a] = resolveShots(bases, targets, { a: { rise: 1, run: 1 }, b: { rise: -1, run: 1 } });
    expect(a).toMatchObject({ won: [0, 2], lost: [1], combo: false, points: 2 });
  });

  it("treats 2/4 and 1/2 as the same line, and handles straight up and down", () => {
    const hits = (d: { rise: number; run: number }) =>
      resolveShots(bases, [t(2, 1), t(0, 5), t(0, -3)], { a: d })[0].won;
    expect(hits({ rise: 2, run: 4 })).toEqual(hits({ rise: 1, run: 2 }));
    expect(hits(VERTICAL)).toEqual([1, 2]);
  });

  it("destroys everything on a line two players share", () => {
    const shots = resolveShots(bases, [t(1, 0), t(2, 0), t(-5, 0)], { a: { rise: 0, run: 1 }, b: { rise: 0, run: 3 } });
    expect(shots.map((s) => s.points)).toEqual([0, 0]);
  });
});

describe("equations", () => {
  it("are exact for every slope and base", () => {
    expect(lineText(equationOf([-4, -1], { rise: 3, run: 2 }))).toBe("y = 3/2 x + 5");
    expect(lineText(equationOf([-4, -1], VERTICAL))).toBe("x = -4");
    for (let run = 1; run <= 6; run++)
      for (let rise = -6; rise <= 6; rise++)
        for (const base of [
          [-4, -1],
          [0, 0],
          [7, -8],
          [-3, 5],
        ] as Point[]) {
          const line = equationOf(base, { rise, run });
          if (line.kind !== "slope") throw new Error("expected a slope");
          const at = (x: number) => P.evaluate([line.intercept, line.slope], x);
          expect(at(base[0])).toEqual({ n: base[1], d: 1 });
          expect(at(base[0] + run)).toEqual({ n: base[1] + rise, d: 1 });
        }
  });
});

describe("a round", () => {
  it("reveals once everyone has locked, and moves on once everyone is ready", () => {
    const g = setUp(3);
    g.lock("ana", 1, 2);
    g.lock("ben", 0, 1);
    expect(g.state.phase).toBe("aim");
    g.lock("cam", 1, 0);
    expect(g.state.phase).toBe("replay");
    expect(g.state.shots.map((s) => [s.id, s.rise, s.run])).toEqual([
      ["ana", 1, 2],
      ["ben", 0, 1],
      ["cam", 1, 0],
    ]);
    expect(game.scores(g.state)).toEqual(Object.fromEntries(g.state.shots.map((s) => [s.id, s.points])));
    for (const { id } of players(3)) g.act(id, { type: "ready", round: 1 });
    expect(g.state).toMatchObject({ phase: "aim", round: 2, shots: [] });
  });

  it("can't be changed after locking, or by a message from an earlier round", () => {
    const g = setUp(2);
    g.lock("ana", 1, 2);
    g.lock("ana", 5, 1);
    g.act("ana", { type: "aim", round: 1, rise: 5, run: 1 });
    expect(g.state.picks.ana).toEqual({ rise: 1, run: 2, locked: true });
    g.act("ben", { type: "lock", round: 9, rise: 1, run: 1 });
    expect(g.state.picks.ben.locked).toBe(false);
  });

  it("locks lines as they are when time runs out", () => {
    const g = setUp(2, { timer: "60" });
    g.act("ana", { type: "aim", round: 1, rise: -3, run: 2 });
    g.send({ type: "tick" }, 59_999);
    expect(g.state.phase).toBe("aim");
    g.send({ type: "tick" }, 60_000);
    expect(g.state.phase).toBe("replay");
    expect(g.state.shots[0]).toMatchObject({ id: "ana", rise: -3, run: 2 });
  });

  it("has no deadline when the timer is off", () => {
    const g = setUp(2);
    g.send({ type: "tick" }, 1e9);
    expect(g.state.phase).toBe("aim");
  });

  it("finishes after the last round, or when the teacher ends it", () => {
    const g = setUp(2, { rounds: 1 });
    g.send({ type: "host", command: "skip" });
    expect(game.isFinished(g.state)).toBe(false);
    g.send({ type: "host", command: "skip" });
    expect(game.isFinished(g.state)).toBe(true);
    const h = setUp(2);
    h.send({ type: "host", command: "end" });
    expect(game.isFinished(h.state)).toBe(true);
  });

  it("refuses lines that aren't allowed", () => {
    const parse = (rise: unknown, run: unknown) => game.parseAction({ type: "lock", round: 1, rise, run });
    expect(parse(6, 6)).not.toBeNull();
    expect(parse(1, 0)).not.toBeNull();
    for (const [rise, run] of [
      [7, 1],
      [1, 7],
      [1, -1],
      [0, 0],
      [2, 0],
      [0.5, 1],
      ["1", 1],
      [NaN, 1],
    ])
      expect(parse(rise, run), `${String(rise)}/${String(run)}`).toBeNull();
    expect(game.parseAction(null)).toBeNull();
    expect(DIRECTIONS.every(isAllowed)).toBe(true);
  });
});

describe("the briefing and the equation bonus", () => {
  it("starts with a briefing that anyone can skip, and deals in late arrivals", () => {
    const g = setUp(2, { tutorial: true, timer: "60" });
    expect(g.state.phase).toBe("brief");
    g.lock("ana", 1, 1);
    expect(g.state.picks.ana.locked).toBe(false);
    g.send({ type: "join", player: { id: "cam", name: "Cam" }, back: false });
    for (const { id } of players(3)) g.act(id, { type: "ready", round: 1 }, 90_000);
    expect(g.state).toMatchObject({ phase: "aim", round: 1, endsAt: 150_000, ready: [] });
    expect(g.state.bases.cam).toBeDefined();
  });

  it("ends the briefing for everyone when the teacher skips it, and only the briefing", () => {
    const g = setUp(2, { tutorial: true });
    const skip = () => g.send({ type: "host", command: "choose", choice: { skipBriefing: true } });
    skip();
    expect(g.state.phase).toBe("aim");
    skip();
    expect(g.state.phase).toBe("aim");
  });

  it("pays 1 point for the right equation and nothing for a wrong one", () => {
    const g = setUp(2);
    const points = (id: string) => g.state.shots.find((s) => s.id === id)!;
    const plain = resolveShots(g.state.bases, g.state.targets, { ana: { rise: 2, run: 4 }, ben: { rise: 1, run: 1 } });
    const eq = parseLine(lineText(equationOf(g.state.bases.ana, { rise: 1, run: 2 })))!;
    g.act("ana", { type: "lock", round: 1, rise: 2, run: 4, eq });
    // Nobody can see it before the reveal.
    expect(JSON.stringify([game.viewForPlayer(g.state, "ben"), game.viewForHost(g.state)])).not.toContain('"eq"');
    g.act("ben", { type: "lock", round: 1, rise: 1, run: 1, eq: [0, 1, 99] });
    expect(points("ana")).toMatchObject({ wrote: true, points: plain[0].points + 1 });
    expect(points("ben")).toEqual(plain[1]);
  });

  it("drops an equation that isn't three sensible whole numbers", () => {
    const parse = (eq: unknown) => game.parseAction({ type: "lock", round: 1, rise: 1, run: 1, eq });
    expect(parse([1, -1, 0])).toHaveProperty("eq");
    for (const bad of ["y = x", [1, 2], [0, 0, 1], [0.5, 1, 1]]) expect(parse(bad)).not.toHaveProperty("eq");
  });
});

describe("coming and going", () => {
  it("keeps a student's choice while they reconnect, and doesn't wait for them", () => {
    const g = setUp(3);
    g.act("ana", { type: "aim", round: 1, rise: 2, run: 5 });
    g.send({ type: "leave", playerId: "ana", gone: false });
    g.send({ type: "join", player: { id: "ana", name: "Ana" }, back: true });
    expect(game.viewForPlayer(g.state, "ana").mine).toEqual({ rise: 2, run: 5, locked: false });
    g.send({ type: "leave", playerId: "ana", gone: false });
    g.lock("ben", 1, 1);
    g.lock("cam", 1, 1);
    expect(g.state.phase).toBe("replay");
    expect(g.state.shots[0]).toMatchObject({ id: "ana", rise: 2, run: 5 });
  });

  it("reveals if the last student everyone was waiting for leaves", () => {
    const g = setUp(2);
    g.lock("ana", 1, 1);
    g.send({ type: "leave", playerId: "ben", gone: true });
    expect(g.state.phase).toBe("replay");
    g.act("ana", { type: "ready", round: 1 });
    expect(g.state.players.map((p) => p.id)).toEqual(["ana"]);
    expect(g.state.phase).toBe("aim");
  });

  it("brings a late joiner in at the next round", () => {
    const g = setUp(2);
    g.send({ type: "join", player: { id: "cam", name: "Cam" }, back: false });
    expect(game.viewForPlayer(g.state, "cam").mine).toBeNull();
    g.lock("cam", 1, 1);
    expect(g.state.picks.cam).toBeUndefined();
    g.lock("ana", 1, 1);
    g.lock("ben", 1, 2);
    expect(g.state.phase).toBe("replay");
    g.send({ type: "host", command: "skip" });
    expect(g.state.round).toBe(2);
    expect(g.state.bases.cam).toBeDefined();
    expect(new Set(g.state.players.map((p) => p.slot)).size).toBe(3);
  });
});

describe("hidden choices", () => {
  it("change nothing on anyone else's screen, or on the projector, until the reveal", () => {
    // Whatever Ana picks, everyone else must receive exactly the same bytes.
    const seen = new Set<string>();
    for (const d of [...DIRECTIONS, { rise: 2, run: 4 }]) {
      const g = setUp(4);
      g.lock("ana", d.rise, d.run);
      g.act("ben", { type: "aim", round: 1, rise: 3, run: 1 });
      const others = ["ben", "cam", "dee"].map((id) => game.viewForPlayer(g.state, id));
      seen.add(JSON.stringify([others, game.viewForHost(g.state)]));
    }
    expect(seen.size).toBe(1);
  });
});

describe("the ruleset option", () => {
  it("is classic unless the teacher changes it, with pods of 6", () => {
    const config = defaultsOf(game.config);
    expect(config.ruleset).toBe("classic");
    expect(game.podSize!(config)).toBe(6);
    const g = setUp(2);
    expect(g.state.ruleset).toBe("classic");
    // A fleet move means nothing here.
    const before = g.state;
    g.act("ana", { type: "plan", round: 1, plan: [], lock: true } as never);
    expect(g.state).toBe(before);
  });
});

describe("whole games", () => {
  it("play through with bots, keep every platform rule, and repeat exactly from the same seed", () => {
    let biggest = 0;
    for (let seed = 0; seed < 25; seed++) {
      const options = { seed, players: 2 + (seed % 5), config: { rounds: 8 } };
      const a = playThrough(game, options);
      expect(playThrough(game, options)).toEqual(a);
      biggest = Math.max(biggest, a.biggestView);
    }
    expect(biggest).toBeLessThan(4096);
  });
});

describe("the reveal's timing", () => {
  it("fires one ship at a time, but never keeps a full board waiting", () => {
    expect(startOf(1, 2)).toBeGreaterThan(startOf(0, 2));
    expect(barrageLength(32)).toBeLessThan(5);
    expect(barrageLength(0)).toBeGreaterThan(0);
  });

  it("knows when a shot reaches a target, on either side of its base", () => {
    const ends = clipLine([0, 0], { rise: 1, run: 1 }, 10);
    expect(passes([0, 0], [5, 5], ends)).toBeCloseTo(0.5);
    expect(passes([0, 0], [-10, -10], ends)).toBeCloseTo(1);
  });
});
