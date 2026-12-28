import { describe, expect, it } from "vitest";
import { defaultsOf } from "../../core/params";
import { LIMITS } from "../../multiplayer/protocol";
import { playThrough } from "../../multiplayer/testing/playthrough";
import { DIRECTIONS } from "./board";
import game from "./index";
import { REVEAL_MS, WAITS } from "./pod";
import { BREAK_MS, parseAction, parseChoice } from "./rules";
import { checkLeaks, emptyReport, playGame } from "./sim";
import { champions } from "./state";
import { Table } from "./table";

const late = REVEAL_MS + 20_000;
const podSizes = (t: Table) => t.state.pods.map((p) => p.seats.filter((s) => s.player !== null).length);
const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);

describe("a season", () => {
  it("starts with everyone finding their pod, then plays, and does it again", () => {
    const t = new Table(16);
    expect(t.state.phase).toBe("break");
    expect(podSizes(t)).toEqual([4, 4, 4, 4]);
    expect(t.view("p1").slot).not.toBeNull();
    t.wait(BREAK_MS);
    expect(t.state.phase).toBe("play");
    expect(t.state.pods.every((p) => p.turn === 1)).toBe(true);
    t.choose({ do: "endRound" });
    expect([t.state.phase, t.state.level]).toEqual(["break", 2]);
    t.skip().choose({ do: "endRound" }).skip().choose({ do: "endRound" });
    expect(t.state.phase).toBe("results");
    t.skip();
    expect(game.isFinished(t.state)).toBe(true);
  });

  it("uses a two-seat map for one or two players, and four seats for more", () => {
    expect(new Table(2).state.pods.map((p) => p.seats.length)).toEqual([2]);
    expect(new Table(3).state.pods[0].seats.map((s) => s.player)).toEqual(["p1", "p2", "p3", null]);
    // One student gets a bot for company.
    expect(new Table(1).state.pods[0].seats.map((s) => s.player)).toEqual(["p1", "bot-1"]);
  });

  it("gives each pod its own map and the players a new seat each round", () => {
    const t = new Table(4);
    const seat = () => t.pod("p1").seats.findIndex((s) => s.player === "p1");
    const seen = [seat()];
    for (let i = 0; i < 2; i++) {
      t.skip().choose({ do: "endRound" });
      seen.push(seat());
    }
    expect(seen).toEqual([0, 1, 2]);
    expect(new Set(new Table(16).state.pods.map((p) => p.map.id)).size).toBe(4);
  });

  it("adds up points over rounds, and only the round's own while it's on", () => {
    const report = emptyReport();
    const s = playGame({ players: 8, seed: 3, skill: "sharp" }, report);
    expect(s.players.some((p) => p.total > 10)).toBe(true);
    expect(game.scores(s)).toEqual(Object.fromEntries(s.players.map((p) => [p.id, p.total])));
  });

  it("gives every pod one more turn when the round is out of time", () => {
    const t = new Table(8, { roundMinutes: 2 }).skip();
    t.now += 120_000;
    t.wait(0);
    expect(t.state.phase).toBe("break");
    expect(t.state.history[0].pods).toHaveLength(2);
  });

  it("ends early with what's been played so far", () => {
    const t = new Table(8).skip().send({ type: "host", command: "end" });
    expect(game.isFinished(t.state)).toBe(true);
    expect(t.state.history).toHaveLength(1);
  });
});

describe("pods", () => {
  it("go on without each other", () => {
    const t = new Table(8).skip();
    const [one, two] = t.state.pods;
    for (const s of one.seats) t.move(s.player!, "wait");
    expect(t.state.pods.map((p) => p.turn)).toEqual([2, 1]);
    expect(t.state.pods[1]).toBe(two);
  });

  it("can each be paused, resumed or hurried by the teacher", () => {
    const t = new Table(8).skip();
    t.choose({ do: "pause", pod: 1 }).wait(late);
    expect(t.state.pods.map((p) => p.turn)).toEqual([1, 2]);
    t.choose({ do: "resume", pod: 1 }).choose({ do: "resolve", pod: 1 });
    expect(t.state.pods.map((p) => p.turn)).toEqual([2, 2]);
    const waits = t.state.pods[0].seats.map((s) => s.waits);
    expect(waits).toEqual([2, 2, 2, 2]);
  });

  it("ignore a move meant for another pod, round or turn", () => {
    const t = new Table(8).skip();
    const me = t.state.pods[0].seats[0].player!;
    const before = t.state;
    const send = (over: object) => t.send({ type: "action", playerId: me, action: { type: "lock", pod: 1, level: 1, turn: 1, move: "wait", ...over } }).state; // prettier-ignore
    expect(send({ pod: 2 })).toBe(before);
    expect(send({ level: 2 })).toBe(before);
    expect(send({ turn: 2 })).toBe(before);
    expect(send({})).not.toBe(before);
  });
});

describe("the bracket", () => {
  const finished = () => playGame({ players: 16, seed: 11, config: { podMode: "bracket" } }, emptyReport());

  it("puts the leaders in Gold, and crowns the Finals winner and the season leader", () => {
    const s = finished();
    const [, second, last] = s.history;
    expect(second.pods.map((p) => p.name)).toEqual(["Gold", "Silver", "Bronze", "Copper"]);
    const first = new Map(s.history[0].pods.flatMap((p) => p.rows.map((r) => [r.player, r.points] as const)));
    const points = second.pods.map((p) => p.rows.map((r) => first.get(r.player)!));
    for (let i = 0; i < 3; i++) expect(Math.min(...points[i])).toBeGreaterThanOrEqual(Math.max(...points[i + 1]));
    expect(last.pods.map((p) => p.championship)).toEqual([true, false, false, false]);
    const { finals, season } = champions(s);
    expect(last.pods[0].rows.filter((r) => r.place === 1).map((r) => r.player)).toEqual(finals);
    const best = Math.max(...s.players.map((p) => p.total));
    expect(s.players.filter((p) => p.total === best).map((p) => p.id)).toEqual(season);
  });

  it("shows who climbed", () => {
    const t = new Table(8, { podMode: "bracket", levels: 4 });
    t.skip().choose({ do: "endRound" });
    // Nobody was on the ladder in round 1.
    expect(t.host.board.every((r) => r.moved === null)).toBe(true);
    const [gold, silver] = t.state.pods.map((p) => p.seats[0].player!);
    t.skip().choose({ do: "endRound" }).choose({ do: "move", player: silver, to: 1, swap: gold });
    const moved = new Map(t.host.board.map((r) => [r.id, r]));
    for (const id of [gold, silver]) {
      const r = moved.get(id)!;
      expect(r.moved).toBe(r.pod! < r.before! ? "up" : r.pod! > r.before! ? "down" : "same");
    }
  });
});

describe("the bench", () => {
  it("takes turns, and can look at any pod", () => {
    const t = new Table(18);
    const benched = () => t.host.board.filter((r) => r.pod === null).map((r) => r.id);
    const first = benched();
    expect(first).toHaveLength(2);
    t.skip();
    const [id] = first;
    expect(t.view(id)).toMatchObject({ slot: null, pending: null });
    t.send({ type: "action", playerId: id, action: { type: "watch", pod: 3 } });
    expect(t.view(id).pod?.id).toBe(3);
    // Someone with a game of their own can't look around.
    const busy = t.pod("p" + (first.includes("p1") ? 2 : 1)).seats[0].player!;
    const before = t.state;
    expect(t.send({ type: "action", playerId: busy, action: { type: "watch", pod: 2 } }).state).toBe(before);
    t.choose({ do: "endRound" });
    expect(benched().some((x) => first.includes(x))).toBe(false);
  });
});

describe("coming and going", () => {
  it("lets a late student watch, then play from the next round", () => {
    const t = new Table(6).skip();
    t.send({ type: "join", player: { id: "new", name: "New" }, back: false });
    expect(t.view("new")).toMatchObject({ slot: null, phase: "play" });
    expect(t.view("new").pod).not.toBeNull();
    t.choose({ do: "endRound" });
    expect(t.view("new").slot).not.toBeNull();
    expect(podSizes(t)).toEqual([4, 3]);
  });

  it("gives a drone's seat to someone who comes during a break", () => {
    const t = new Table(6);
    t.send({ type: "join", player: { id: "new", name: "New" }, back: false });
    expect(podSizes(t)).toEqual([4, 3]);
  });

  it("keeps a choice through a refresh in the middle of a turn", () => {
    const t = new Table(4).skip().move("p1", "east", "pick");
    const pending = t.view("p1").pending;
    expect(pending).toMatchObject({ move: "east", locked: false });
    t.send({ type: "leave", playerId: "p1", gone: false });
    expect(t.view("p1").pending).toEqual(pending);
    t.send({ type: "join", player: { id: "p1", name: "Name 1" }, back: true });
    expect(t.view("p1").pending).toEqual(pending);
    expect(t.seat("p1").away).toBe(false);
  });

  it("doesn't hold up a pod for someone who's gone, and seats nobody there next time", () => {
    const t = new Table(4).skip().send({ type: "leave", playerId: "p4", gone: true });
    for (const id of ["p1", "p2", "p3"]) t.move(id, "wait");
    t.wait(1);
    expect(t.state.pods[0].turn).toBe(2);
    t.choose({ do: "endRound" });
    expect(podSizes(t)).toEqual([3]);
  });

  it("closes a pod everyone has left", () => {
    const t = new Table(8).skip();
    for (const s of t.state.pods[1].seats) t.send({ type: "leave", playerId: s.player!, gone: true });
    expect(t.state.pods.map((p) => p.over)).toEqual([false, true]);
  });
});

describe("moving players between rounds", () => {
  it("swaps two, moves one where there's room, and uses the bench", () => {
    const t = new Table(7);
    const [a, b] = t.state.pods.map((p) => p.seats.find((s) => s.player)!.player!);
    t.choose({ do: "move", player: a, to: 2, swap: b });
    expect([t.pod(a).id, t.pod(b).id]).toEqual([2, 1]);
    t.choose({ do: "move", player: b, to: 2 });
    expect(podSizes(t)).toEqual([3, 4]);
    const full = t.state;
    expect(t.choose({ do: "move", player: t.state.pods[0].seats.find((s) => s.player)!.player!, to: 2 }).state).toBe(full); // prettier-ignore
    t.choose({ do: "move", player: a, to: 0 });
    expect(t.host.board.find((r) => r.id === a)?.pod).toBeNull();
  });

  it("changes the size of the map when it has to, and never while a round is on", () => {
    const t = new Table(4, { podCount: "2" });
    expect(podSizes(t)).toEqual([2, 2]);
    const id = t.state.pods[0].seats[0].player!;
    t.choose({ do: "move", player: id, to: 2 });
    expect(t.state.pods.map((p) => p.map.slots.length)).toEqual([2, 4]);
    const last = t.state.pods[0].seats.find((s) => s.player)!.player!;
    const before = t.state;
    expect(t.choose({ do: "move", player: last, to: 2 }).state).toBe(before);
    t.skip();
    const playing = t.state;
    expect(t.choose({ do: "move", player: id, to: 1 }).state).toBe(playing);
  });
});

describe("what each screen is told", () => {
  it("shows a student only their own pod", () => {
    const t = new Table(16).skip();
    for (const id of ids(16)) {
      const v = t.view(id);
      expect(v.pod?.seats.some((s) => s.player === id)).toBe(true);
      const others = t.state.pods.filter((p) => p.id !== v.pod!.id).flatMap((p) => p.seats.map((s) => s.player));
      const text = JSON.stringify(v);
      for (const o of others) expect(text).not.toContain(`"${o}"`);
    }
  });

  it("is the same whatever move someone else has pending", () => {
    // Stronger than searching for the move: nothing at all may depend on it, except that they've locked in.
    const strip = (x: unknown) => JSON.stringify(x);
    for (const type of ["pick", "lock"] as const) {
      const seen = DIRECTIONS.map((d) => {
        const t = new Table(8).skip().move("p1", d, type);
        checkLeaks(t.state, ids(8));
        return strip([
          t.host,
          ...ids(8)
            .slice(1)
            .map((id) => t.view(id)),
        ]);
      });
      expect(new Set(seen).size).toBe(1);
      if (type === "pick") expect(seen[0]).toBe(strip([new Table(8).skip().host, ...ids(8).slice(1).map((id) => new Table(8).skip().view(id))])); // prettier-ignore
    }
  });

  it("offers highlights and other pods once their own is done", () => {
    const t = new Table(8).skip();
    const [one] = t.state.pods;
    const me = one.seats[0].player!;
    for (let i = 0; i < one.cap; i++) t.choose({ do: "resolve", pod: 1 });
    expect(t.state.phase).toBe("play");
    const v = t.view(me);
    expect([v.slot, v.pod?.id]).toEqual([null, 2]);
    if (v.best) expect(v.best.pod.id).toBe(1);
  });

  it("has a clock for each student's own turn", () => {
    const t = new Table(8).skip();
    const [one, two] = t.state.pods.map((p) => p.seats[0].player!);
    t.now = 7000;
    t.choose({ do: "resolve", pod: 2 });
    expect(game.phase(t.state, one).endsAt).toBe(late);
    expect(game.phase(t.state, two).endsAt).toBe(7000 + late);
    expect(game.phase(t.state).endsAt).toBe(9 * 60_000);
  });
});

describe("messages", () => {
  it("accepts only what the screens send", () => {
    const good = { type: "lock", pod: 1, level: 1, turn: 3, move: "east" };
    expect(parseAction({ ...good, extra: 1 })).toEqual(good);
    expect(parseAction({ type: "pick", pod: 1, level: 1, turn: 3, move: null })?.type).toBe("pick");
    for (const bad of [
      null,
      5,
      "lock",
      {},
      { ...good, move: "up" },
      { ...good, move: null },
      { ...good, turn: 1.5 },
      { ...good, pod: "1" },
      { type: "watch" },
    ])
      // prettier-ignore
      expect(parseAction(bad)).toBeNull();
    for (const bad of [null, {}, { do: "pause" }, { do: "move", player: "a" }, { do: "calm", on: 1 }])
      expect(parseChoice(bad)).toBeNull();
    expect(parseChoice({ do: "move", player: "a", to: 0 })).toEqual({ do: "move", player: "a", to: 0 });
  });
});

describe("the setup page", () => {
  const notes = (players: number, over = {}) => game.setupNotes!({ ...defaultsOf(game.config), ...over } as never, players); // prettier-ignore
  it("says what will happen as students arrive", () => {
    expect(notes(1)).toEqual(["With one student, a bot plays too."]);
    expect(notes(7)).toEqual(["7 players: 2 pods of 4 or 3."]);
    expect(notes(30).at(-1)).toBe("Stage 2's 8-slot maps or Team Steering handle bigger classes.");
    expect(notes(Infinity)).toHaveLength(1);
  });
});

describe("whole games", () => {
  it.each([
    [2, {}],
    [7, { podMode: "bracket" }],
    [16, { podMode: "bracket", levels: 2 }],
    [21, { levels: 2 }],
  ])(
    "%i players",
    (players, config) => {
      const a = playThrough(game, { seed: 4, players, config });
      expect(a.biggestView).toBeLessThan(LIMITS.messageBytes - 1024);
      expect(playThrough(game, { seed: 4, players, config }).state).toEqual(a.state);
    },
    60_000,
  );
});

describe("bots", () => {
  it("play a practice game against one person who does nothing but wait and be nudged", () => {
    const t = new Table(1, { practice: true, bots: 7, levels: 1 }).skip();
    expect(podSizes(t)).toEqual([4, 4]);
    for (let i = 0; i < 4000 && t.state.phase === "play"; i++) t.wait(250);
    expect(t.state.phase).toBe("results");
    const bots = t.state.players.filter((p) => p.bot);
    expect(bots.some((b) => b.total > 0)).toBe(true);
    expect(Object.keys(game.scores(t.state))).toEqual(["p1"]);
  });

  it("take a while to choose, and less once the student has", () => {
    const t = new Table(1, { practice: true, bots: 3 }).skip();
    t.wait(1000);
    expect(t.state.pods[0].seats.some((s) => s.locked)).toBe(false);
    t.move("p1", "wait");
    for (let i = 0; i < 12; i++) t.wait(250);
    expect(t.state.pods[0].turn).toBe(2);
  });

  it("never fall, and do better the sharper they are", () => {
    const report = emptyReport();
    for (let seed = 0; seed < 25; seed++) playGame({ players: 12, seed, config: { levels: 2 } }, report);
    const { novice, average, sharp } = report.skills;
    expect(novice.falls + average.falls + sharp.falls).toBe(0);
    expect(novice.points / novice.plays).toBeGreaterThan(0);
    expect(average.points / average.plays).toBeGreaterThan(novice.points / novice.plays);
    expect(sharp.points / sharp.plays).toBeGreaterThan(novice.points / novice.plays);
  }, 60_000);

  it("wait for a paused pod", () => {
    const t = new Table(1, { practice: true, bots: 3 }).skip().choose({ do: "pause", pod: 1 });
    t.wait(60_000);
    expect(t.state.pods[0].seats.every((s) => !s.locked && s.waits === WAITS)).toBe(true);
  });
});
