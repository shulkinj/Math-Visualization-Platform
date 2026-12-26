/**
 * `npm run sim -- fake-equivalents`: whole games between bots of known skill, with no network, checked against the
 * rules as they go, and a report for tuning the points. Only the simulator and the tests load this file.
 */
import { streamFor } from "../../core/math";
import { equivalent, mustParse } from "../../core/math/expr";
import { defaultsOf } from "../../core/params";
import type { GameEvent } from "../../multiplayer/game";
import { findLeak } from "../../multiplayer/testing/leaks";
import { botOf, playBot, SKILLS, type Bot, type Skill } from "./bots";
import { findSatisfier, satisfies } from "./challenges";
import game from "./index";
import type { Action } from "./rules";
import { buildSchedule, type SpiceConfig } from "./schedule";
import { settleRound } from "./settle";
import { isTarget, isTruths, planOf, promptOf, type State } from "./state";
import type { PlayerView } from "./views";

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}

export interface Tally {
  players: number;
  points: number;
  votes: number;
  right: number;
  /** Votes their cards got, out of the votes they could have got. */
  fooled: number;
  chances: number;
  bets: number;
  betsWon: number;
  chips: number;
  rejected: number;
}

export interface Report {
  games: number;
  rounds: number;
  skills: Record<Skill, Tally>;
  /** Points handed out, by what for. Chips count what the bank paid, less what vanished. */
  points: { fooling: number; liar: number; found: number; chips: number };
  cards: { dealt: number; met: number; swaps: number };
  targets: { dealt: number; hit: number };
}

const tally = (): Tally => ({ players: 0, points: 0, votes: 0, right: 0, fooled: 0, chances: 0, bets: 0, betsWon: 0, chips: 0, rejected: 0 }); // prettier-ignore

export const emptyReport = (): Report => ({
  games: 0,
  rounds: 0,
  skills: { novice: tally(), average: tally(), sharp: tally() },
  points: { fooling: 0, liar: 0, found: 0, chips: 0 },
  cards: { dealt: 0, met: 0, swaps: 0 },
  targets: { dealt: 0, hit: 0 },
});

export interface GameOptions {
  players: number;
  seed: number;
  skill?: Skill;
  config?: Record<string, unknown>;
  teams?: number;
  /** Search every message for other players' secrets. Slower. */
  leaks?: boolean;
}

/** What `--skill` may be. */
export const SKILL_NAMES = SKILLS;

export const botAt = (seat: number, seed: number, skill?: Skill): Omit<Bot, "rng"> => ({
  ...botOf(seat, seed),
  ...(skill && { skill }),
});

/** For the networked simulator: how the bot in this seat plays. */
export const botFor = (seat: number, seed: number, skill?: Skill) => (view: PlayerView, rng: () => number) =>
  playBot(view, { ...botAt(seat, seed, skill), rng });

/** Enough goes for a bot to use up its tries and tests, swap, bet and lock in. */
const GOES = 60;

/** Plays one game, throws if any rule is broken, and adds what happened to the report. */
export function playGame(
  { players, seed, skill, config = {}, teams = 0, leaks = true }: GameOptions,
  report: Report,
): State {
  const ids = Array.from({ length: players }, (_, i) => `p${String(i + 1).padStart(2, "0")}`);
  const bots = ids.map((_, i) => ({ ...botAt(i, seed, skill), rng: streamFor(`sim:${i}`, seed) }));
  const full = { ...defaultsOf(game.config), ...config } as SpiceConfig;
  let step = 0;
  let now = 0;
  let state: State = game.init({
    config: full as never,
    players: ids.map((id, i) => ({ id, name: `Bot ${i + 1}`, ...(teams && { teamId: `team${i % teams}` }) })),
    now,
    rng: streamFor("sim:init", seed),
  });
  const planned = buildSchedule(full);
  const send = (e: GameEvent<Action>) => {
    const next = game.reduce(state, e, { now, rng: streamFor(`sim:step:${step}`, seed) }).state;
    if (next !== state) step++;
    state = next;
  };
  const look = () => {
    if (!leaks) return;
    for (const viewer of [null, ...ids]) {
      const view = viewer === null ? game.viewForHost(state) : game.viewForPlayer(state, viewer);
      const leak = findLeak(game, state, ids, viewer, JSON.stringify(view));
      check(!leak, `${viewer ?? "The projector"} can see ${leak}'s secret in round ${state.round} (${state.phase})`);
    }
  };

  look();
  while (!game.isFinished(state)) {
    const { phase, round } = state;
    if (phase === "write" || phase === "vote") {
      for (let go = 0; go < GOES && state.phase === phase; go++) {
        ids.forEach((id, i) => {
          if (state.phase !== phase) return;
          const move = playBot(game.viewForPlayer(state, id), bots[i]);
          if (!move) return;
          const action = game.parseAction(JSON.parse(JSON.stringify(move)));
          check(action, `Not a move: ${JSON.stringify(move)}`);
          send({ type: "action", playerId: id, action });
        });
        if (go === 0) look();
      }
      if (phase === "write") checkWriting(state, planned, report);
    }
    now += 1000;
    const before = state;
    if (state.phase === phase && state.round === round) send({ type: "host", command: "skip" });
    if (before.phase === "reveal" && state.phase === "proof") checkRound(before, state, bots, report);
    look();
  }

  report.games++;
  state.players.forEach((p, i) => {
    const t = report.skills[bots[i].skill];
    t.players++;
    t.points += p.score;
    if (p.swapped) report.cards.swaps++;
  });
  return state;
}

/** Twists only when they're due, and every challenge possible and met. */
function checkWriting(s: State, planned: ReturnType<typeof buildSchedule>, report: Report) {
  const plan = planOf(s);
  check(JSON.stringify(plan) === JSON.stringify(planned[s.round - 1]), `Round ${s.round} isn't what the schedule says`);
  const { matchPoint, constraints, wagers } = plan.mechanics;
  check(s.round > 1 || !(matchPoint || constraints || wagers), "Round 1 has a twist");
  const prompt = promptOf(s);
  const read = (text: string) => mustParse(text, prompt.variable);
  const truth = read(prompt.expression);
  for (const [id, e] of Object.entries(s.entries)) {
    const c = e.challenge;
    check(!!c === (matchPoint || constraints), `${id} has the wrong number of challenges in round ${s.round}`);
    if (e.fake !== null)
      check(equivalent(read(e.fake), truth) === (plan.kind === "truths"), `${id} got away with “${e.fake}”`);
    if (c?.k === "match") {
      check(matchPoint, `A target came too early, in round ${s.round}`);
      report.targets.dealt++;
      if (e.hit) report.targets.hit++;
    }
    if (c?.k === "card") {
      check(constraints, `A card came too early, in round ${s.round}`);
      check(c.card === "wild" || findSatisfier(c.card, prompt, plan.kind), `Nobody could do ${c.card} for ${prompt.expression}`); // prettier-ignore
      check(e.fake === null || satisfies(c.card, read(e.fake), truth), `“${e.fake}” isn't ${c.card}`);
      report.cards.dealt++;
      if (e.fake !== null) report.cards.met++;
    }
  }
}

/** Adds up the round again from the votes alone, and compares it with the scores. */
function checkRound(before: State, after: State, bots: readonly { skill: Skill }[], report: Report) {
  const { multiplier, mechanics } = planOf(before);
  const old = new Map(before.players.map((p) => [p.id, p.score]));
  const have = new Map(old);
  const pay = (id: string, n: number) => have.set(id, have.get(id)! + n);
  const picks = before.pods.flatMap((pod) =>
    pod.players.flatMap((id) => {
      const b = before.ballots[id];
      return b.card === null ? [] : [{ id, card: pod.cards[b.card], bet: b.wager ?? 0 }];
    }),
  );
  for (const { id, card } of picks) {
    if (isTarget(card)) pay(id, 3 * multiplier);
    for (const a of isTarget(card) ? [] : card.authors) pay(a, (before.entries[a].hit ? 3 : 2) * multiplier);
  }
  let made = [...have].reduce((sum, [id, n]) => sum + n - old.get(id)!, 0);
  for (const { id, card, bet } of picks.sort((a, b) => (a.id < b.id ? -1 : 1))) {
    check(!bet || mechanics.wagers, `${id} bet in round ${before.round}, before wagers`);
    if (isTarget(card)) {
      pay(id, bet);
      made += bet;
      continue;
    }
    const lost = Math.min(bet, have.get(id)!);
    pay(id, -lost);
    if (!card.authors.length) made -= lost;
    [...card.authors].sort().forEach((a, i, all) => {
      const each = Math.floor(lost / all.length);
      pay(a, i ? each : lost - each * (all.length - 1));
    });
  }
  let change = 0;
  for (const p of after.players) {
    check(p.score >= 0, `${p.id} has ${p.score} points`);
    check(p.score === have.get(p.id), `${p.id} has ${p.score} points, not ${have.get(p.id)}`);
    change += p.score - old.get(p.id)!;
  }
  check(change === made, `${change} points appeared, but ${made} were given out`);

  report.rounds++;
  const s = settleRound(before);
  const sum = (part: Record<string, number>) => Object.values(part).reduce((a, b) => a + b, 0);
  report.points.fooling += sum(s.fool);
  report.points.liar += sum(s.liar);
  report.points.found += sum(s.found);
  report.points.chips += s.bank - s.vanished;
  before.players.forEach((p, i) => {
    const t = report.skills[bots[i].skill];
    t.rejected += before.entries[p.id].rejected?.n ?? 0;
    const pick = picks.find((x) => x.id === p.id);
    if (pick) {
      t.votes++;
      if (isTarget(pick.card)) t.right++;
      if (pick.bet) {
        t.bets++;
        t.chips += pick.bet;
        if (isTarget(pick.card)) t.betsWon++;
      }
    }
    const pod = before.pods.find((x) => x.players.includes(p.id))!;
    if (pod.cards.some((c) => c.authors.includes(p.id))) {
      t.chances += pod.players.length - 1;
      t.fooled += picks.filter((x) => x.card.authors.includes(p.id)).length;
    }
  });
  check(!isTruths(before) || before.pods.every((pod) => pod.cards.filter((c) => c.kind === "lie").length === 1), "A group has no imposter"); // prettier-ignore
}

export function runGames(options: GameOptions, games: number): Report {
  const report = emptyReport();
  for (let i = 0; i < games; i++) {
    const game = { ...options, seed: options.seed + i };
    const end = playGame(game, report);
    // The first game again, to be sure the seed decides everything.
    if (i === 0) check(JSON.stringify(playGame(game, emptyReport())) === JSON.stringify(end), "The same seed played out differently"); // prettier-ignore
  }
  return report;
}

export function describe(r: Report): string {
  const percent = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : "–");
  const mean = (a: number, b: number) => (b ? (a / b).toFixed(1) : "–");
  const line = (cells: string[]) => `  ${cells.map((c, i) => (i ? c.padStart(12) : c.padEnd(10))).join("")}`;
  const { points: p, cards, targets } = r;
  const all = p.fooling + p.liar + p.found + p.chips;
  return [
    `Balance over ${r.games} ${r.games === 1 ? "game" : "games"} (${r.rounds} rounds)`,
    line(["", "points", "fool rate", "found it", "bets won", "chips a bet", "sent back"]),
    ...SKILLS.filter((s) => r.skills[s].players).map((s) => {
      const t = r.skills[s];
      return line([
        s,
        mean(t.points, t.players),
        percent(t.fooled, t.chances),
        percent(t.right, t.votes),
        percent(t.betsWon, t.bets),
        mean(t.chips, t.bets),
        mean(t.rejected, t.players),
      ]);
    }),
    `  Cards      ${cards.dealt} dealt, ${percent(cards.met, cards.dealt)} met, ${cards.swaps} swaps (${percent(cards.swaps, cards.dealt)})`,
    `  Targets    ${targets.dealt} dealt, ${percent(targets.hit, targets.dealt)} hit`,
    `  Points     ${percent(p.fooling, all)} fooling, ${percent(p.liar, all)} Perfect Liar, ${percent(p.found, all)} finding the right card, ${percent(p.chips, all)} chips`,
  ].join("\n");
}
