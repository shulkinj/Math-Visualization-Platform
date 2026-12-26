import { describe, expect, expectTypeOf, it } from "vitest";
import { mulberry32 } from "../../core/math";
import { playThrough } from "../../multiplayer/testing/playthrough";
import { playBot, SKILLS, thinkMs, type Bot, type Skill } from "./bots";
import game from "./index";
import { describe as report, emptyReport, playGame, runGames } from "./sim";
import type { State } from "./state";
import { Table } from "./table";
import type { PlayerView } from "./views";

const bot = (skill: Skill, seed: number): Bot => ({
  skill,
  habit: 0.4,
  curious: 0.7,
  bold: 0.6,
  rng: mulberry32(seed),
});
const ALL = {
  matchPoint: true,
  matchPointStart: 2,
  constraints: true,
  constraintsStart: 2,
  wagers: true,
  wagersStart: "2",
};

describe("bots", () => {
  it("are given a student's view and nothing else", () => {
    expectTypeOf(playBot).parameter(0).toEqualTypeOf<PlayerView>();
    expectTypeOf(playBot).parameters.toEqualTypeOf<[PlayerView, Bot]>();
    expectTypeOf<Bot>().toEqualTypeOf<{
      skill: Skill;
      habit: number;
      curious: number;
      bold: number;
      rng: () => number;
    }>();
  });
  it("play the same whatever is hidden from them", () => {
    for (const truthsPlacement of ["off", "mode"]) {
      const t = new Table({ config: { spice: "custom", rounds: 3, truthsPlacement, ...ALL } }).toRound(2);
      for (const phase of ["write", "vote"] as const) {
        t.to(phase);
        const twin: State = structuredClone(t.state);
        for (const [id, e] of Object.entries(twin.entries)) if (id !== "p1") e.challenge = { k: "match", x0: 1 };
        for (const [id, b] of Object.entries(twin.ballots)) if (id !== "p1") b.wager = 3;
        for (const pod of twin.pods) pod.cards.forEach((c) => (c.kind = c.kind === "real" ? "house" : "real"));
        twin.prompts = twin.prompts.map((p) => ({ ...p, answer: "0", mistakes: [] }));
        for (const skill of SKILLS)
          for (let seed = 0; seed < 25; seed++) {
            const move = playBot(game.viewForPlayer(t.state, "p1"), bot(skill, seed));
            expect(playBot(game.viewForPlayer(twin, "p1"), bot(skill, seed))).toEqual(move);
          }
      }
    }
  });
  it("take their time, without always being last", () => {
    for (const skill of SKILLS)
      for (let seed = 0; seed < 200; seed++) {
        expect(thinkMs(skill, true, mulberry32(seed))).toBeGreaterThan(2000);
        expect(thinkMs(skill, true, mulberry32(seed))).toBeLessThan(13_000);
        expect(thinkMs(skill, false, mulberry32(seed))).toBeGreaterThan(800);
      }
    // In a real practice game, on the game's own clock.
    const t = new Table({ players: 1, config: { practice: true, bots: 12 } }).to("write");
    const doneAt = () => t.host.tiles.filter((x) => x.bot && x.status !== "thinking").length;
    for (let i = 0; i < 8; i++) t.wait(250);
    expect(doneAt()).toBe(0);
    for (let i = 0; i < 28; i++) t.wait(250);
    expect(doneAt()).toBeGreaterThan(0);
    expect(doneAt()).toBeLessThan(12);
    for (let i = 0; i < 100; i++) t.wait(250);
    expect(doneAt()).toBeGreaterThanOrEqual(11);
    expect(t.state.phase).toBe("write"); // they wait for the student
  });
  it("can fill a practice game with every twist, and never take a student's place", () => {
    for (const spice of ["mild", "medium", "hot"]) {
      const t = new Table({ players: 1, config: { practice: true, bots: 12, spice, rounds: 6 } });
      expect(t.state.players.filter((p) => p.bot)).toHaveLength(12);
      expect(t.state.players.filter((p) => p.bot).every((p) => /^bot-\d+$/.test(p.id) && p.name.startsWith("Bot "))).toBe(true); // prettier-ignore
      const written = new Set<number>();
      while (t.state.phase !== "debrief") {
        const { phase, round } = t.state;
        for (let i = 0; i < 80 && t.state.phase === phase && (phase === "write" || phase === "vote"); i++) t.wait(250);
        if (phase === "write" && Object.values(t.state.entries).filter((e) => e.fake).length >= 10) written.add(round);
        if (t.state.phase === phase && t.state.round === round) t.skip();
      }
      expect(written.size, spice).toBe(6);
      expect(Object.keys(game.scores(t.state))).toEqual(["p1"]);
    }
  });
});

describe("simulated games", () => {
  it("keep every rule in every preset, and in custom ones", () => {
    const configs = [
      ...["none", "mild", "medium", "hot"].flatMap((spice) => [6, 8].map((rounds) => ({ spice, rounds }))),
      { spice: "custom", rounds: 4, truthsPlacement: "mode", ...ALL },
      { spice: "custom", rounds: 3, truthsPlacement: "finale", ...ALL, maxWager: 5 },
      { spice: "custom", rounds: 3, truthsPlacement: "twist", twistRound: 2, testsPerRound: 0, houseFakes: "off" },
    ];
    configs.forEach((config, i) => playGame({ players: 5 + i, seed: i, config, teams: i % 3 ? 0 : 3 }, emptyReport()));
  }, 60_000);
  it("finish with a class of 30, at 6 and 8 rounds of hot", () => {
    for (const rounds of [6, 8]) {
      const r = runGames({ players: 30, seed: 3, config: { spice: "hot", rounds } }, 1);
      expect(r.cards.dealt).toBeGreaterThan(0);
      expect(r.targets.hit).toBeGreaterThan(0);
      expect(r.points.liar).toBeGreaterThan(0);
      expect(report(r)).toMatch(/Balance over 1 game/);
    }
  }, 60_000);
  it("fit the message limit for 40 players, through the platform's own checks", () => {
    const config = { spice: "custom", rounds: 3, truthsPlacement: "finale", ...ALL, podSize: 8, maxOptions: 9 };
    expect(playThrough(game, { seed: 9, players: 40, config }).biggestView).toBeLessThan(7000);
  }, 60_000);
  it("reward skill, without leaving novices with nothing", () => {
    const { skills } = runGames({ players: 6, seed: 1, config: { spice: "hot", rounds: 6 }, leaks: false }, 200);
    const mean = (s: Skill) => skills[s].points / skills[s].players;
    expect(mean("sharp")).toBeGreaterThan(mean("novice"));
    expect(mean("novice")).toBeGreaterThan(0);
  }, 60_000);
});
