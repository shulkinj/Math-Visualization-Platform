import { describe, expect, it } from "vitest";
import { shuffle, streamFor } from "../../core/math";
import { type BoardMap, falls } from "./board";
import { mapsFor } from "./maps";
import {
  deadlineOf,
  GRACE_MS,
  isPlaying,
  PLAN_MAX,
  type Pod,
  type PodEvent,
  reducePod,
  REVEAL_MS,
  type Seat,
  WAITS,
  watchMs,
} from "./pod";
import { plan, podOn, settle } from "./table";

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
  it("goes once everyone has planned a move, after a moment to take it back", () => {
    let p = plan(podOn(lanes, ["a", "b"]), "a", "east", 0);
    expect(settle(p).turn).toBe(1);
    p = plan(p, "b", "wait", 6000);
    expect(p.turn).toBe(1);
    expect(settle(p, 6000 + GRACE_MS - 1)).toBe(p);
    expect(reducePod(p, { type: "undo", player: "b", run: 0 }, 6100).seats[1].plan).toEqual([]);
    p = settle(p, 6000 + GRACE_MS);
    expect(p.turn).toBe(2);
    expect(p.last?.steps.map((s) => s.end)).toEqual(["moved", "stayed"]);
    expect(p.seats.every((s) => s.plan.length === 0)).toBe(true);
  });

  it("never goes before the last one has been seen", () => {
    let p = settle(plan(plan(podOn(lanes, ["a", "b"]), "a", ["east", "west"]), "b", ["wait", "wait"]));
    expect(settle(p, p.since + watchMs(p.last) - 1)).toBe(p);
    p = settle(p, p.since + watchMs(p.last));
    expect(p.turn).toBe(3);
  });

  it("spends a wait when time runs out, then nudges once they're gone, never over an edge", () => {
    const map = mapsFor(2)[0];
    let p = podOn(map, ["a", "b"]);
    let now = 0;
    const next = () => {
      now += late;
      p = reducePod(plan(p, "b", "wait", now - 1), { type: "tick" }, now);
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
    expect(plan(spent, "a", "wait")).toBe(spent);
    // Planned waits count too.
    const one = { ...p, seats: p.seats.map((s) => ({ ...s, waits: 1 })) };
    expect(plan(one, "a", ["wait", "wait", "east"]).seats[0].plan).toEqual(["wait", "east"]);
  });

  it("doesn't wait for someone who's lost their connection, unless everyone has", () => {
    let p = reducePod(podOn(lanes, ["a", "b"]), { type: "away", player: "b", away: true }, 1);
    p = settle(plan(p, "a", "east"));
    expect(p.turn).toBe(2);
    p = reducePod(p, { type: "away", player: "a", away: true }, p.since);
    expect(settle(p)).toBe(p);
    expect(settle(p, p.since + late).turn).toBe(3);
  });

  it("stops its own clock while it's paused", () => {
    let p = reducePod(podOn(lanes, ["a"]), { type: "pause" }, 1000);
    expect(deadlineOf(p)).toBeNull();
    expect(reducePod(p, { type: "tick" }, 10 * late)).toBe(p);
    expect(plan(p, "a", "east")).toBe(p);
    p = reducePod(p, { type: "resume" }, 51_000);
    expect(deadlineOf(p)).toBe(50_000 + late);
  });
});

describe("a plan", () => {
  it("is used up one move a turn, and can grow while it is", () => {
    let p = plan(plan(podOn(lanes, ["a", "b"]), "a", ["east", "west", "east", "west"]), "b", ["wait", "wait"]);
    expect(seatIn(p, "a").plan).toEqual(["east", "west", "east"]);
    expect(PLAN_MAX).toBe(3);
    p = settle(p);
    expect(seatIn(p, "a").plan).toEqual(["west", "east"]);
    // Sent before the turn went and here after it: still the same plan, so it goes on the end.
    p = reducePod(p, { type: "add", player: "a", run: 0, move: "wait" }, p.since);
    expect(seatIn(p, "a").plan).toEqual(["west", "east", "wait"]);
    p = reducePod(p, { type: "undo", player: "a", run: 0 }, p.since);
    expect(seatIn(p, "a").plan).toEqual(["west", "east"]);
    p = reducePod(p, { type: "clear", player: "a", run: 0 }, p.since);
    expect(seatIn(p, "a").plan).toEqual([]);
    expect(settle(p).turn).toBe(2);
  });

  it("is thrown away by a bump, along with anything still on its way", () => {
    let p = podOn(field([{ start: { x: 1, y: 1 }, goal: { x: 8, y: 8 } }, { start: { x: 4, y: 1 }, goal: { x: 0, y: 8 } }]), ["a", "b"]); // prettier-ignore
    p = settle(plan(plan(p, "a", ["east", "north", "north"]), "b", ["west", "north"]));
    expect(p.last?.steps.map((s) => s.end)).toEqual(["bounced", "bounced"]);
    expect(p.seats.map((s) => [s.plan, s.run, s.dropped])).toEqual([[[], 1, 2], [[], 1, 1]]); // prettier-ignore
    expect(reducePod(p, { type: "add", player: "a", run: 0, move: "north" }, p.since)).toBe(p);
    expect(plan(p, "a", "north").seats[0].plan).toEqual(["north"]);
  });

  it("can be made for the next lap while off the board, and waits until it's back", () => {
    let p = plan(plan(podOn(lanes, ["a", "b"]), "a", ["east", "east", "east"]), "b", ["wait", "wait", "wait"]);
    p = settle(settle(p));
    expect(p.seats[0]).toMatchObject({ at: null, plan: [], points: 5 });
    p = settle(plan(p, "a", ["east", "east"]));
    expect(p.seats[0]).toMatchObject({ at: { x: 0, y: 0 }, plan: ["east", "east"] });
    p = settle(plan(p, "b", "north"));
    expect(p.seats[0]).toMatchObject({ at: { x: 1, y: 0 }, plan: ["east"] });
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
      for (const [id, m] of Object.entries(a)) p = plan(p, id, m);
      p = reducePod(p, { type: "resolve" }, p.since);
      expect(p.turn).toBe(turn + 1);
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
    p = settle(plan(plan(p, "a", "east"), "b", ["east", "east"]));
    expect(p.last?.steps[0]).toMatchObject({ lap: 2, points: 5 });
    p = settle(p);
    expect(p.last?.steps[1]).toMatchObject({ lap: 1, points: 4 });
  });

  it("brings the block back the next turn, and asks nothing of it meanwhile", () => {
    let p = podOn(lanes, ["a", "b"]);
    p = plan(plan(p, "a", ["east", "east"]), "b", ["wait", "wait", "wait"]);
    p = settle(settle(p));
    expect(p.seats[0].at).toBeNull();
    p = settle(p);
    expect(p.last?.steps[0].end).toBe("spawned");
    expect(p.seats[0].at).toEqual({ x: 0, y: 0, orient: "stand" });
    expect(p.seats[0].waits).toBe(WAITS);
  });

  it("leaves a moment to see why when nobody has a move", () => {
    let p = podOn(lanes, ["a"]);
    p = settle(settle(plan(p, "a", ["east", "east"])));
    expect(p.seats[0].at).toBeNull();
    expect(settle(p, p.since + 1000)).toBe(p);
    expect(settle(p, p.since + REVEAL_MS).turn).toBe(4);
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
    p = settle(plan(plan(p, "a", "east"), "b", "east"));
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
      const move = (["north", "east", "south", "west", "wait"] as const)[Math.floor(rng() * 5)];
      if (rng() < 0.15) return { type: "resolve" };
      return rng() < 0.2
        ? { type: rng() < 0.5 ? "undo" : "clear", player, run: 0 }
        : { type: "add", player, run: 0, move };
    });
  });
  // Each event is for whatever plan its player has.
  const send = (p: Pod, e: PodEvent) => reducePod(p, "run" in e ? { ...e, run: seatIn(p, e.player).run } : e, 1);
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
