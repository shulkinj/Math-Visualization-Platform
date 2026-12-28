/**
 * `npm run sim -- block-party`: whole games between bots of known skill, with no network, checked against the rules as
 * they go. Only the simulator and the tests load this file. `--pods` and `--pod-mode` set the pods.
 */
import { streamFor } from "../../core/math";
import { defaultsOf } from "../../core/params";
import type { GameEvent } from "../../multiplayer/game";
import { findLeak } from "../../multiplayer/testing/leaks";
import { falls, overlaps } from "./board";
import { type Skill, SKILLS, skillOf } from "./bots";
import game, { playView } from "./index";
import { isPlaying, PLAN_MAX, type Pod } from "./pod";
import type { Action } from "./rules";
import { podOf, type State } from "./state";
import type { PlayerView } from "./views";

export const SKILL_NAMES = SKILLS;
export const FLAGS = { pods: "podCount", "pod-mode": "podMode" };

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}

/** For the networked simulator: how the bot in this seat plays. */
export const botFor =
  (seat: number, seed: number, skill: Skill = skillOf(seat, seed)) =>
  (view: PlayerView, rng: () => number) =>
    playView(view, skill, rng);

interface Tally {
  /** One player's part in one round. */
  plays: number;
  points: number;
  docks: number;
  bumps: number;
  falls: number;
  nudges: number;
  /** Rounds without a single dock. */
  blank: number;
}
export interface Report {
  games: number;
  levels: number;
  skills: Record<Skill, Tally>;
  /** Rounds sat out, and players who did it twice running. */
  benched: number;
  repeats: number;
  /** Turns with a bump that knocked on to someone else. */
  cascades: number;
  turns: number;
  /** Minutes for a whole game, and for the fastest and slowest pod in each round, at a student's pace. */
  minutes: number[];
  spread: { fast: number; slow: number; rounds: number };
}

const none = (): Tally => ({ plays: 0, points: 0, docks: 0, bumps: 0, falls: 0, nudges: 0, blank: 0 });
export const emptyReport = (): Report => ({
  games: 0,
  levels: 0,
  skills: { novice: none(), average: none(), sharp: none() },
  benched: 0,
  repeats: 0,
  cascades: 0,
  turns: 0,
  minutes: [],
  spread: { fast: 0, slow: 0, rounds: 0 },
});

export interface GameOptions {
  players: number;
  seed: number;
  skill?: Skill;
  config?: Record<string, unknown>;
}

/** Nobody shares a cell, nobody stands where they'd fall, and the points add up. */
function checkPod(p: Pod) {
  const on = p.seats.flatMap((s) => s.at ?? []);
  on.forEach((a, i) => {
    check(!falls(p.map, a), `A block is resting over a gap in ${p.name}`);
    check(!on.slice(i + 1).some((b) => overlaps(a, b)), `Two blocks overlap in ${p.name}, turn ${p.turn}`);
  });
  for (const s of p.seats) {
    check(s.points >= 3 * s.docks.length && s.points <= 5 * s.docks.length, "Points don't match docks");
    check(s.player !== null || s.points === 0, "A drone scored");
    check(s.waits >= 0, "Someone waited too often");
  }
}

/** Plays one game on a pretend clock, with each pod at its own pace, and adds what happened to the report. */
export function playGame({ players, seed, skill, config = {} }: GameOptions, report: Report): State {
  const ids = Array.from({ length: players }, (_, i) => `p${String(i + 1).padStart(2, "0")}`);
  const skills = ids.map((_, i) => skill ?? skillOf(i, seed));
  const rngs = ids.map((_, i) => streamFor(`sim:${i}`, seed));
  const pace = streamFor("sim:pace", seed);
  let now = 0;
  let state: State = game.init({
    config: { ...defaultsOf(game.config), ...config } as never,
    players: ids.map((id, i) => ({ id, name: `Bot ${i + 1}` })),
    now,
    rng: streamFor("sim:init", seed),
  });
  const send = (e: GameEvent<Action>) => (state = game.reduce(state, e, { now, rng: () => 0 }).state);

  /** When each player will add a move to their plan, and which it is. They go on planning while others think. */
  const due = new Map<string, { key: string; at: number }>();
  const paces = new Map<string, number>();
  let level = 0;
  let began = 0;
  let ended: number[] = [];
  let wasOut = new Set<string>();
  for (let step = 0; !game.isFinished(state); step++) {
    check(step < 100_000, "The game never ends");
    if (state.phase !== "play") {
      send({ type: "host", command: "skip" });
      continue;
    }
    if (state.level !== level) {
      level = state.level;
      began = now;
      ended = [];
      const out = new Set(ids.filter((id) => !podOf(state, id)));
      report.benched += out.size;
      report.repeats += [...out].filter((id) => wasOut.has(id)).length;
      wasOut = out;
    }
    // Whoever is next to choose, does.
    let next: { id: string; at: number } | null = null;
    ids.forEach((id) => {
      const pod = podOf(state, id);
      const seat = pod?.seats.find((s) => s.player === id);
      if (!pod || !seat || !isPlaying(pod) || seat.plan.length >= PLAN_MAX) return;
      const key = `${level}:${pod.id}:${seat.run}:${pod.turn + seat.plan.length}`;
      const podKey = `${level}:${pod.id}`;
      if (!paces.has(podKey)) paces.set(podKey, 2500 + pace() * 5000);
      if (due.get(id)?.key !== key)
        due.set(id, {
          key,
          at: Math.max(now, seat.plan.length ? 0 : pod.since + 1000) + pace() * 2 * paces.get(podKey)!,
        });
      const { at } = due.get(id)!;
      if (!next || at < next.at) next = { id, at };
    });
    const before = state;
    const chosen = next as { id: string; at: number } | null;
    if (chosen && chosen.at <= now + 250) {
      now = Math.max(now, chosen.at);
      const i = ids.indexOf(chosen.id);
      const action = playView(game.viewForPlayer(state, chosen.id), skills[i], rngs[i]);
      // A plan that ends in a dock has nothing to add. They look again when the turn has gone.
      if (action) send({ type: "action", playerId: chosen.id, action });
      else due.set(chosen.id, { ...due.get(chosen.id)!, at: Infinity });
      send({ type: "tick" });
    } else {
      now += 250;
      send({ type: "tick" });
    }
    if (state === before) continue;
    // A round that just finished is in the state before it moved on, all but its last turn.
    const pods = state.level === level && state.phase === "play" ? state.pods : [];
    pods.forEach((p, i) => {
      const old = before.pods[i];
      if (p === old || p.last === old.last) return;
      checkPod(p);
      report.turns++;
      if (p.last!.waves.length > 1) report.cascades++;
      if (p.over) {
        ended.push(now - began);
        count(p, report, ids, skills);
      }
    });
    if (state.phase !== "play") {
      const last = before.pods.find((p) => !p.over)!;
      ended.push(now - began);
      const record = state.history.at(-1)!.pods.find((p) => p.id === last.id)!;
      count(last, report, ids, skills, record.rows);
      report.spread.fast += Math.min(...ended) / 60_000;
      report.spread.slow += Math.max(...ended) / 60_000;
      report.spread.rounds++;
    }
  }
  check(state.history.length === state.settings.levels, "Some rounds weren't played");
  for (const p of state.players) {
    const sum = state.history.flatMap((r) => r.pods.flatMap((x) => x.rows)).filter((r) => r.player === p.id);
    check(p.total === sum.reduce((n, r) => n + r.points, 0), `${p.id}'s rounds don't add up`);
  }
  report.games++;
  report.levels += state.history.length;
  report.minutes.push(now / 60_000 + (state.settings.levels * 12) / 60);
  return state;
}

/** `rows` has the final points and docks, for a pod seen just before its last turn. */
function count(
  pod: Pod,
  report: Report,
  ids: string[],
  skills: Skill[],
  rows?: { player: string; points: number; docks: number }[],
) {
  for (const s of pod.seats) {
    const i = s.player === null ? -1 : ids.indexOf(s.player);
    if (i < 0) continue;
    const row = rows?.find((r) => r.player === s.player) ?? { points: s.points, docks: s.docks.length };
    const t = report.skills[skills[i]];
    t.plays++;
    t.points += row.points;
    t.docks += row.docks;
    t.bumps += s.bumps;
    t.falls += s.falls;
    t.nudges += s.nudges;
    if (!row.docks) t.blank++;
  }
}

/** Searches every view for other players' secrets, on every step of one game. Slow, so only once. */
export function checkLeaks(state: State, ids: string[]) {
  for (const viewer of [null, ...ids]) {
    const view = viewer === null ? game.viewForHost(state) : game.viewForPlayer(state, viewer);
    const leak = findLeak(game, state, ids, viewer, JSON.stringify(view));
    check(!leak, `${viewer ?? "The projector"} can see ${leak}'s move`);
  }
}

export function runGames({ players, seed, skill, config }: GameOptions, games: number): Report {
  const report = emptyReport();
  for (let i = 0; i < games; i++) playGame({ players, seed: seed + i, skill, config }, report);
  return report;
}

const per = (n: number, of: number) => (of ? n / of : 0);
export function describe(r: Report): string {
  const all = SKILLS.reduce((sum, k) => {
    for (const key of Object.keys(sum) as (keyof Tally)[]) sum[key] += r.skills[k][key];
    return sum;
  }, none());
  const line = (t: Tally) =>
    `${per(t.docks, t.plays).toFixed(2)} docks, ${per(t.points, t.plays).toFixed(1)} points, ${per(t.bumps, t.plays).toFixed(2)} bounces, ${t.falls} falls, ${per(t.nudges, t.plays).toFixed(2)} nudges, ${((100 * t.blank) / (t.plays || 1)).toFixed(0)}% without a dock`;
  const mean = r.minutes.reduce((a, b) => a + b, 0) / r.minutes.length;
  return [
    `${r.games} games, ${r.levels} rounds, ${r.turns} turns. For each player in each round:`,
    `  Everyone     ${line(all)}`,
    ...SKILLS.filter((k) => r.skills[k].plays).map((k) => `  ${k.padEnd(12)} ${line(r.skills[k])}`),
    `  Knock-ons    ${((100 * r.cascades) / r.turns).toFixed(1)}% of turns had a bump that stopped someone behind`,
    `  Bench        ${(r.benched / r.levels).toFixed(1)} watching each round, ${r.repeats} times twice in a row`,
    `  Time         ${mean.toFixed(1)} minutes a game at a student's pace. Pods took ${(r.spread.fast / r.spread.rounds).toFixed(1)} to ${(r.spread.slow / r.spread.rounds).toFixed(1)} minutes a round`,
  ].join("\n");
}
