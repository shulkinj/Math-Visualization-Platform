import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Bots } from "./bots";
import type { AnyGame } from "./game";
import { HostSession, type HostSnapshot } from "./hostSession";
import { shareBots } from "./pods";
import { loadGame } from "./registry";
import { toyGame } from "./testing/toyGame";
import type { HostTransport, PresenceEvent } from "./transport";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** A room with nobody on the other end. */
function room() {
  let tell: (e: PresenceEvent) => void = () => {};
  let hear: (data: unknown, from: string) => void = () => {};
  const seats = new Map<string, boolean>();
  const sent: { to?: string }[] = [];
  const transport = {
    code: "BCDF",
    key: "k",
    origins: null,
    locked: false,
    seats,
    connect: () => Promise.resolve(),
    send: (_: unknown, to?: string) => void sent.push({ to }),
    onMessage: (fn: typeof hear) => void (hear = fn),
    onPresence: (fn: typeof tell) => void (tell = fn),
    setLocked: () => {},
    kick: () => {},
    endRoom: () => {},
    close: () => {},
  } as unknown as HostTransport;
  const host = new HostSession({ transport, nameMode: "custom", seed: 5 });
  const join = (id: string) => {
    seats.set(id, true);
    tell({ type: "player", id, status: "joined" } as PresenceEvent);
    hear({ k: "name", name: `Player ${id}` }, id);
  };
  return { host, join, sent, say: (id: string, a: unknown) => hear({ k: "act", a }, id) };
}
const some = (count: number): Bots => ({ count, skill: "mixed" });
const botsIn = (host: HostSession) => host.game!.pods.map((p) => p.bots?.length ?? 0);
const toy: AnyGame = toyGame;
interface Toy {
  round: number;
  shown: boolean;
  words: Record<string, string>;
  players: { id: string; name: string; here: boolean }[];
}
const state = (host: HostSession, pod = 0) => host.game!.pods[pod].state as Toy;

describe("sharing bots among boards", () => {
  it("evens out the boards, and never overfills them", () => {
    expect(shareBots([4, 3, 3], 2, 6)).toEqual([0, 1, 1]);
    expect(shareBots([2], 3, 6)).toEqual([3]);
    expect(shareBots([6, 5], 5, 6)).toEqual([0, 1]);
    expect(shareBots([], 3, 6)).toEqual([]);
  });
});

describe("bots in a room", () => {
  it("let one person start a game for two, and play their own moves", () => {
    const { host, join, say, sent } = room();
    expect(host.canStart(toy, 1)).toBe(false);
    join("a");
    expect(host.canStart(toy)).toBe(false);
    host.start(toy, {}, 0, some(2));
    expect(state(host).players.map((p) => p.id)).toEqual(["a", "bot1", "bot2"]);
    expect(
      state(host)
        .players.slice(1)
        .every((p) => p.name.endsWith(" Bot")),
    ).toBe(true);
    vi.advanceTimersByTime(3000);
    expect(Object.keys(state(host).words).sort()).toEqual(["bot1", "bot2"]);
    say("a", { hide: "mine" });
    expect(state(host).shown).toBe(true);
    // Nothing is ever sent to a bot, and the results are only for people.
    expect(sent.every((m) => m.to === "a")).toBe(true);
    expect(host.standings().map((s) => s.id)).toEqual(["a"]);
    host.playAgain();
    expect(botsIn(host)).toEqual([2]);
    host.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("wait while the game is paused", () => {
    const { host, join } = room();
    join("a");
    host.start(toy, {}, 0, some(2));
    host.setPaused(true);
    vi.advanceTimersByTime(10_000);
    expect(state(host).words).toEqual({});
    host.setPaused(false);
    vi.advanceTimersByTime(3000);
    expect(Object.keys(state(host).words)).toHaveLength(2);
    host.dispose();
  });

  it("give up their seats to late arrivals", () => {
    const { host, join } = room();
    join("a");
    host.start(toy, {}, 0, some(3));
    expect(botsIn(host)).toEqual([3]);
    for (const [i, id] of ["b", "c", "d"].entries()) {
      join(id);
      expect(botsIn(host)).toEqual([2 - i]);
    }
    expect(host.game!.pods[0].players).toEqual(["a", "b", "c", "d"]);
    vi.advanceTimersByTime(5000);
    expect(state(host).words).toEqual({});
    host.dispose();
  });

  it("never add a board", () => {
    const { host, join } = room();
    for (const id of "abcde") join(id);
    host.start(toy, {}, 0, some(3));
    expect(host.game!.pods.map((p) => p.players.length)).toEqual([3, 2]);
    expect(botsIn(host)).toEqual([1, 2]);
    expect(new Set(host.game!.pods.flatMap((p) => p.bots!.map((b) => b.id))).size).toBe(3);
    host.dispose();
  });

  it("carry on after the teacher's page is refreshed", async () => {
    const first = room();
    first.join("a");
    first.host.start(toy, {}, 0, some(2));
    const saved = JSON.parse(JSON.stringify(first.host.snapshot())) as HostSnapshot;
    first.host.dispose();
    const { host, join } = room();
    await host.open(saved, toy);
    join("a");
    vi.advanceTimersByTime(3000);
    // "a" had left by the time this room opened, so only its bots are there to play on.
    expect(state(host).words).toHaveProperty("bot1");
    host.dispose();
  });

  it("play Slope Snipers with a class from start to finish", async () => {
    const def = await loadGame("slope-snipers");
    for (const ruleset of ["classic", "fleet"]) {
      const { host, join } = room();
      join("a");
      join("b");
      host.start(def, { ruleset, rounds: 2, volleys: 2, tutorial: false, timer: "60" }, 0, some(3));
      expect(botsIn(host)).toEqual([3]);
      // Neither person ever does anything, so only the timers and the bots move it on.
      for (let s = 0; s < 900 && host.stage === "play"; s++) {
        vi.advanceTimersByTime(1000);
        if (s % 90 === 89) host.skipPhase();
      }
      expect(host.stage, ruleset).toBe("end");
      const scores = def.scores(host.game!.pods[0].state);
      expect(Object.keys(scores)).toHaveLength(5);
      host.dispose();
    }
  });

  it("are the game's own where it brings some, shared among its boards", async () => {
    const def = await loadGame("half-plane-land-grab");
    const { host, join } = room();
    for (let i = 0; i < 12; i++) join(`p${i}`);
    host.start(def, { arenaMode: "pods" }, 0, some(3));
    const counts = host.game!.pods.map((p) => (p.state as { players: unknown[] }).players.length);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(15);
    expect(botsIn(host)).toEqual([0, 0]);
    host.playAgain();
    expect(host.game!.pods.flatMap((p) => (p.state as { players: unknown[] }).players)).toHaveLength(15);
    host.dispose();
  });
});

it("a room saved with the old options still opens, with its game as it was", async () => {
  const def = await loadGame("half-plane-land-grab");
  const { host, join } = room();
  join("a");
  host.start(def, {}, 0, some(4));
  const saved = JSON.parse(JSON.stringify(host.snapshot())) as HostSnapshot;
  host.dispose();
  delete saved.game!.bots;
  saved.game!.config = { ...saved.game!.config, practice: false, bots: 7, botSkill: "mixed" };
  const later = room();
  later.join("a");
  await later.host.open(saved, def);
  const players = () => (later.host.game!.pods[0].state as { players: unknown[] }).players;
  expect(players()).toHaveLength(5);
  // Nobody had asked for bots, so another game has none.
  later.host.endGame();
  later.host.playAgain();
  expect(players()).toHaveLength(1);
  later.host.dispose();
});
