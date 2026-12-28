import { describe, expect, it } from "vitest";
import { shuffle, streamFor } from "../../core/math";
import { type BoardMap, falls } from "./board";
import { mapsFor } from "./maps";
import { deadlineOf, isPlaying, type Pod, type PodEvent, reducePod, REVEAL_MS, type Seat, WAITS } from "./pod";
import { lock, podOn } from "./table";

const field = (slots: BoardMap["slots"]): BoardMap => ({
  id: "field",
  rows: Array<string>(9).fill("........."),
  slots,
});
/** Each goal is one roll from standing: two cells over, lying down, then up. */
const lanes = field([0, 2, 4, 6].map((y) => ({ start: { x: 0, y }, goal: { x: 3, y } })));
const seatIn = (p: Pod, player: string): Seat => p.seats.find((s) => s.player === player)!;
const late = REVEAL_MS + 20_000;

describe("a turn", () => {
  it("ends when the last player locks in, without waiting for the clock", () => {
    let p = podOn(lanes, ["a", "b"]);
    p = lock(p, "a", "east");
    expect(p.turn).toBe(1);
    expect(seatIn(p, "a").locked).toBe(true);
    p = lock(p, "b", "wait");
    expect(p.turn).toBe(2);
    expect(p.last?.steps.map((s) => s.end)).toEqual(["moved", "stayed"]);
    expect(p.seats.every((s) => !s.locked && s.pick === null)).toBe(true);
  });

  it("lets a choice change until it's locked, and ignores one for another turn", () => {
    let p = podOn(lanes, ["a", "b"]);
    const pick = (move: "east" | "north" | null, turn = 1) => (p = reducePod(p, { type: "pick", player: "a", turn, move }, 1)); // prettier-ignore
    pick("east");
    pick("north");
    expect(seatIn(p, "a").pick).toBe("north");
    const before = p;
    expect(pick("east", 2)).toBe(before);
    p = lock(p, "a", "east");
    const locked = p;
    expect(pick("north")).toBe(locked);
  });

  it("spends a wait when time runs out, then nudges once they're gone, never over an edge", () => {
    const map = mapsFor(2)[0];
    let p = podOn(map, ["a", "b"]);
    let now = 0;
    const next = () => {
      now += late;
      p = reducePod(lock(p, "b", "wait", now - 1), { type: "tick" }, now);
      return p.last!.steps[0];
    };
    for (let i = 0; i < WAITS; i++) expect(next()).toMatchObject({ how: "timeout", end: "stayed" });
    expect(seatIn(p, "a").waits).toBe(0);
    for (let i = 0; i < 12 && isPlaying(p); i++) {
      const s = next();
      expect(s.how).toBe("nudged");
      if (s.to) expect(falls(map, s.to)).toBe(false);
    }
    expect(seatIn(p, "a").nudges).toBeGreaterThan(5);
  });

  it("refuses a wait with none left", () => {
    const p = podOn(lanes, ["a", "b"]);
    const spent = { ...p, seats: p.seats.map((s) => ({ ...s, waits: 0 })) };
    expect(lock(spent, "a", "wait")).toBe(spent);
  });

  it("doesn't wait for someone who's lost their connection, unless everyone has", () => {
    let p = reducePod(podOn(lanes, ["a", "b"]), { type: "away", player: "b", away: true }, 1);
    p = lock(p, "a", "east");
    expect(p.turn).toBe(2);
    p = reducePod(p, { type: "away", player: "a", away: true }, 2);
    expect(reducePod(p, { type: "tick" }, 100)).toBe(p);
    expect(reducePod(p, { type: "tick" }, 100 + late).turn).toBe(3);
  });

  it("stops its own clock while it's paused", () => {
    let p = reducePod(podOn(lanes, ["a"]), { type: "pause" }, 1000);
    expect(deadlineOf(p)).toBeNull();
    expect(reducePod(p, { type: "tick" }, 10 * late)).toBe(p);
    expect(lock(p, "a", "east")).toBe(p);
    p = reducePod(p, { type: "resume" }, 51_000);
    expect(deadlineOf(p)).toBe(50_000 + late);
  });
});

describe("docking", () => {
  it("scores 5, 5, 3 and 0 for laps on turns 9, 9, 11 and never", () => {
    // Everyone needs two rolls east. The others wait their turn.
    let p = podOn(lanes, ["a", "b", "c", "d"]);
    p = { ...p, turn: 8, cap: 30 };
    const go = (a: Record<string, "east" | "north" | "south" | "wait">) => {
      const turn = p.turn;
      p = { ...p, seats: p.seats.map((s) => ({ ...s, waits: 3 })) };
      for (const [id, m] of Object.entries(a)) p = lock(p, id, m);
      if (p.turn === turn) p = reducePod(p, { type: "resolve" }, 1);
    };
    go({ a: "east", b: "east", c: "wait", d: "wait" });
    go({ a: "east", b: "east", c: "wait", d: "wait" });
    expect(p.last?.steps.map((s) => s.points)).toEqual([5, 5, undefined, undefined]);
    go({ c: "east", d: "wait" });
    go({ a: "wait", b: "wait", c: "east", d: "wait" });
    expect(p.seats.map((s) => s.docks)).toEqual([[9], [9], [11], []]);
    expect(p.seats.map((s) => s.points)).toEqual([5, 5, 3, 0]);
    expect(p.last?.steps[2]).toMatchObject({ end: "docked", lap: 1, points: 3 });
  });

  it("ranks each lap by itself", () => {
    let p = podOn(lanes, ["a", "b"]);
    p = { ...p, seats: p.seats.map((s, i) => (i ? s : { ...s, docks: [2], points: 5, at: { x: 1, y: 0, orient: "lieX" } })) }; // prettier-ignore
    p = lock(lock(p, "a", "east"), "b", "east");
    expect(p.last?.steps[0]).toMatchObject({ lap: 2, points: 5 });
    p = lock(p, "b", "east");
    expect(p.last?.steps[1]).toMatchObject({ lap: 1, points: 4 });
  });

  it("brings the block back the next turn, and asks nothing of it meanwhile", () => {
    let p = podOn(lanes, ["a", "b"]);
    p = lock(lock(p, "a", "east"), "b", "wait");
    p = lock(lock(p, "a", "east"), "b", "wait");
    expect(p.seats[0].at).toBeNull();
    p = lock(p, "b", "wait");
    expect(p.last?.steps[0].end).toBe("spawned");
    expect(p.seats[0].at).toEqual({ x: 0, y: 0, orient: "stand" });
    expect(p.seats[0].waits).toBe(WAITS);
  });

  it("leaves a moment to see why when nobody has a move", () => {
    let p = podOn(lanes, ["a"]);
    p = lock(lock(p, "a", "east"), "a", "east", 100);
    expect(reducePod(p, { type: "tick" }, 200)).toBe(p);
    expect(reducePod(p, { type: "tick" }, 100 + REVEAL_MS).turn).toBe(4);
  });
});

describe("a round", () => {
  it("ends after its cap, twice the shortest path and six more", () => {
    let p = podOn(mapsFor(2)[1], ["a", "b"]);
    expect(p.cap).toBe(2 * p.dstar + 6);
    for (let i = 0; i < p.cap; i++) {
      expect(p.over).toBe(false);
      p = reducePod(p, { type: "resolve" }, i);
    }
    expect([p.over, p.turn]).toEqual([true, p.cap]);
    expect(reducePod(p, { type: "resolve" }, 99)).toBe(p);
  });

  it("plays out the turn it's on when time runs out", () => {
    let p = reducePod(podOn(lanes, ["a", "b"]), { type: "close" }, 5);
    expect(p.over).toBe(false);
    p = lock(lock(p, "a", "east"), "b", "east");
    expect(p.over).toBe(true);
    expect(p.seats[0].at?.x).toBe(1);
  });

  it("keeps drones on the floor, bumping but never scoring", () => {
    for (const map of mapsFor(4)) {
      let p = podOn(map, ["a", null, null, null], { seed: map.id.length });
      let moved = 0;
      while (!p.over) {
        p = reducePod(p, { type: "resolve" }, 1);
        for (const s of p.last!.steps.slice(1)) {
          expect(["moved", "bounced"]).toContain(s.end);
          if (s.end === "moved") moved++;
        }
      }
      expect(moved).toBeGreaterThan(p.cap);
      expect(p.seats.slice(1).every((s) => s.points === 0 && s.falls === 0)).toBe(true);
    }
  });
});

it("plays out the same however its events are spread among other pods' events", () => {
  const start = [0, 1, 2, 3].map((i) => podOn(mapsFor(4)[i], ["a", "b", "c", null], { id: i + 1, seed: 100 + i }));
  const scripts = start.map((_, i) => {
    const rng = streamFor("script", i);
    return Array.from({ length: 60 + i * 25 }, (): PodEvent => {
      const player = "abc"[Math.floor(rng() * 3)];
      const turn = 0;
      const move = (["north", "east", "south", "west", "wait"] as const)[Math.floor(rng() * 5)];
      return rng() < 0.15 ? { type: "resolve" } : { type: rng() < 0.3 ? "pick" : "lock", player, turn, move };
    });
  });
  // Each event is for whatever turn its own pod is on.
  const send = (p: Pod, e: PodEvent) => reducePod(p, "turn" in e ? { ...e, turn: p.turn } : e, 1);
  const alone = start.map((p, i) => scripts[i].reduce(send, p));
  expect(alone.some((p) => p.seats.some((s) => s.points > 0 || s.bumps > 0))).toBe(true);
  for (let n = 0; n < 40; n++) {
    const order = shuffle(
      streamFor("mix", n),
      scripts.flatMap((s, i) => s.map(() => i)),
    );
    const at = [0, 0, 0, 0];
    const pods = [...start];
    for (const i of order) pods[i] = send(pods[i], scripts[i][at[i]++]);
    expect(pods).toEqual(alone);
  }
});
