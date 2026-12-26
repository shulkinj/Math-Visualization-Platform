import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../core/math";
import { defaultsOf } from "../../core/params";
import type { BotLevel } from "../../multiplayer/game";
import game from "./index";

/** Play a whole game between bots of these levels. Every move must be legal, and nobody may stall. */
function play(levels: BotLevel[], config: object, seed: number): number[] {
  const rng = mulberry32(seed);
  const ids = levels.map((_, i) => `p${i}`);
  let state = game.init({
    config: { ...defaultsOf(game.config), timer: "off", ...config } as never,
    players: ids.map((id) => ({ id, name: id })),
    now: 0,
    rng,
  });
  for (let turns = 0; !game.isFinished(state); turns++) {
    if (turns > 60) throw new Error("The bots got stuck");
    for (const [i, me] of ids.entries()) {
      const move = game.soloAction!(game.viewForPlayer(state, me), { me, level: levels[i], rng });
      if (!move) continue;
      const action = game.parseAction(JSON.parse(JSON.stringify(move)));
      if (!action) throw new Error(`Not a move: ${JSON.stringify(move)}`);
      const next = game.reduce(state, { type: "action", playerId: me, action }, { now: 0, rng }).state;
      if (next === state) throw new Error(`Refused: ${JSON.stringify(move)}`);
      state = next;
    }
  }
  const scores = game.scores(state);
  return ids.map((id) => scores[id]);
}

/** Average score per seat over many games. */
function average(levels: BotLevel[], config: object, games: number): number[] {
  const sums = levels.map(() => 0);
  for (let seed = 1; seed <= games; seed++) play(levels, config, seed).forEach((s, i) => (sums[i] += s));
  return sums.map((s) => s / games);
}

const FLEET = { ruleset: "fleet", events: "random", eventEvery: 2 };

describe("bots for playing alone", () => {
  it("play whole games of both rulesets, with only legal moves", () => {
    for (let seed = 1; seed <= 4; seed++)
      for (const levels of [["easy", "easy"], ["medium", "hard", "easy"], Array(6).fill("hard")] as BotLevel[][])
        for (const tutorial of [true, false]) {
          play(levels, { ruleset: "classic", rounds: 3, tutorial }, seed);
          play(levels, { ...FLEET, volleys: 4, energyPerVolley: 1 + (seed % 4), tutorial }, seed);
        }
  });

  it.each([
    ["classic", "medium", "easy"],
    ["classic", "hard", "medium"],
    ["fleet", "medium", "easy"],
    ["fleet", "hard", "medium"],
  ] as const)(
    "in %s, one %s bot beats a table of %s ones on average",
    (ruleset, better, worse) => {
      const config = { ...FLEET, ruleset, equationBonus: false };
      const [one, ...rest] = average([better, worse, worse, worse], config, 40);
      expect(one).toBeGreaterThan(rest.reduce((a, b) => a + b, 0) / rest.length + 0.5);
    },
    20_000,
  ); // takes about 4 seconds by itself, and longer beside the other tests
});
