import { describe, expect, expectTypeOf, it } from "vitest";
import { mulberry32 } from "../../core/math";
import { playBot, SKILLS, thinkMs, type Bot } from "./bots";
import game from "./index";
import { describe as report, runGames } from "./sim";
import type { State } from "./state";
import { fence, Table } from "./table";
import type { PlayerView } from "./views";

const bot = (skill: Bot["skill"], seed: number): Bot => ({ skill, wary: 0.5, gems: 0.5, rng: mulberry32(seed) });

describe("bots", () => {
  it("are given a student's view and nothing else", () => {
    expectTypeOf(playBot).parameters.toEqualTypeOf<[PlayerView, Bot]>();
    expectTypeOf<Bot>().toEqualTypeOf<{ skill: Bot["skill"]; wary: number; gems: number; rng: () => number }>();
  });
  it("play the same whatever their rivals have chosen", () => {
    const t = new Table({ players: 6, config: { spice: "mild" } }).to("plan", 4);
    const twin: State = structuredClone(t.state);
    for (const id of ["p2", "p3", "p4"]) {
      const at = t.hq(id);
      twin.claims[id] = { anchor: at, planes: [fence(at, [1, 2])], locked: id !== "p2" };
    }
    const hide = (v: PlayerView) => ({ ...v, done: [0, 6] as [number, number] });
    for (const skill of SKILLS)
      for (let seed = 0; seed < 6; seed++)
        expect(playBot(hide(game.viewForPlayer(twin, "p1")), bot(skill, seed))).toEqual(
          playBot(hide(game.viewForPlayer(t.state, "p1")), bot(skill, seed)),
        );
  });
  it("take their time, without always being last", () => {
    for (const skill of SKILLS)
      for (let seed = 0; seed < 100; seed++) {
        const ms = thinkMs(skill, 75_000, mulberry32(seed));
        expect(ms).toBeGreaterThan(4000);
        expect(ms).toBeLessThan(33_000);
        expect(thinkMs(skill, 30_000, mulberry32(seed))).toBeLessThanOrEqual(24_000);
      }
    const t = new Table({ players: 1, config: { practice: true, bots: 12 } }).to("plan");
    for (let i = 0; i < 12; i++) t.wait(250);
    expect(t.host.done).toEqual([0, 13]);
    for (let i = 0; i < 52; i++) t.wait(250);
    expect(t.host.done[0]).toBeGreaterThan(0);
    expect(t.host.done[0]).toBeLessThan(12);
    for (let i = 0; i < 80; i++) t.wait(250);
    expect(t.host.done).toEqual([12, 13]);
    expect(t.state.phase).toBe("plan"); // they wait for the student
  });
  it("hurry up once the student is done, and never push the class over 40", () => {
    const t = new Table({ players: 1, config: { practice: true, bots: 12 } }).to("plan");
    t.claim("p1", { anchor: t.hq("p1"), planes: [fence(t.hq("p1"), [1, 1])] });
    for (let i = 0; i < 40 && t.state.phase === "plan"; i++) t.wait(250);
    expect(t.state.phase).toBe("resolve");
    expect(new Table({ players: 35, config: { practice: true, bots: 12 } }).state.players).toHaveLength(40);
  });
});

describe("the simulator", () => {
  it("checks every rule in every kind of game", () => {
    for (const spice of ["none", "mild", "hot"]) {
      const r = runGames({ players: 6, seed: 7, config: { spice, mapSize: "roomy", reach: 4 } }, 2);
      expect(r.contested.tighter).toBe(r.contested.points - r.contested.tied);
      expect(report(r)).toContain("Balance over 2 games");
      expect(r.arena!.players).toBe(40);
    }
    runGames({ players: 9, seed: 3, teams: 3, config: { spice: "hot" } }, 2);
  }, 30_000);
});
