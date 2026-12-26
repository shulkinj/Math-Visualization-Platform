/**
 * `npm run sim -- half-plane-land-grab`: whole games between bots of known skill, with no network, checked against the
 * rules as they go, and a report for tuning. Only the simulator and the tests load this file.
 */
import { satisfiesAll, streamFor } from "../../core/math";
import { defaultsOf } from "../../core/params";
import type { GameEvent } from "../../multiplayer/game";
import { findLeak } from "../../multiplayer/testing/leaks";
import { applyPatch, diffView } from "../../multiplayer/viewDelta";
import { botOf, misread, playBot, SKILLS, type Bot, type Skill } from "./bots";
import game from "./index";
import { FREE, indexOf, inReach, isBasic, isFlooded, pointAt, scoresOf } from "./map";
import { resolveRound } from "./resolve";
import { scoreList, type Action } from "./rules";
import { buildSchedule, type ScheduleConfig } from "./schedule";
import { inRound, planOf, type State } from "./state";
import type { PlayerView } from "./views";

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}

export interface Tally {
  players: number;
  score: number;
  claims: number;
  claimed: number;
  won: number;
  misread: number;
}

export interface Report {
  games: number;
  rounds: number;
  /** Games that stopped early because nobody could claim anything more. */
  full: number;
  skills: Record<Skill, Tally>;
  sizes: number[];
  contested: { points: number; tighter: number; tied: number };
  /** Claims, and those that won nothing. */
  claims: number;
  wasted: number;
  fences: { solid: number; dashed: number; second: number };
  /** Share of the map still free after each round. */
  free: { sum: number; games: number }[];
  messages: { full: number; change: number; changes: number; bytes: number };
  start: number;
  /** One game with everyone on one map, timed. */
  arena?: { players: number; ms: number; rounds: number };
}

const tally = (): Tally => ({ players: 0, score: 0, claims: 0, claimed: 0, won: 0, misread: 0 });

export const emptyReport = (): Report => ({
  games: 0,
  rounds: 0,
  full: 0,
  skills: { novice: tally(), average: tally(), sharp: tally() },
  sizes: [],
  contested: { points: 0, tighter: 0, tied: 0 },
  claims: 0,
  wasted: 0,
  fences: { solid: 0, dashed: 0, second: 0 },
  free: [],
  messages: { full: 0, change: 0, changes: 0, bytes: 0 },
  start: 0,
});

export interface GameOptions {
  players: number;
  seed: number;
  skill?: Skill;
  config?: Record<string, unknown>;
  teams?: number;
  /** Search every message for other players' secrets, and measure it. Slower. */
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

/** Plays one game, throws if any rule is broken, and adds what happened to the report. */
export function playGame(
  { players, seed, skill, config = {}, teams = 0, leaks = true }: GameOptions,
  report: Report,
): State {
  const ids = Array.from({ length: players }, (_, i) => `p${String(i + 1).padStart(2, "0")}`);
  const bots = ids.map((_, i) => ({ ...botAt(i, seed, skill), rng: streamFor(`sim:${i}`, seed) }));
  const full = { ...defaultsOf(game.config), ...config };
  let step = 0;
  let now = 0;
  let state: State = game.init({
    config: full as never,
    players: ids.map((id, i) => ({ id, name: `Bot ${i + 1}`, ...(teams && { teamId: `team${i % teams}` }) })),
    now,
    rng: streamFor("sim:init", seed),
  });
  const planned = buildSchedule(full as ScheduleConfig);
  const send = (e: GameEvent<Action>) => {
    const next = game.reduce(state, e, { now, rng: streamFor(`sim:step:${step}`, seed) }).state;
    if (next !== state) step++;
    state = next;
  };
  const seen = new Map<string, Record<string, unknown>>();
  const look = () => {
    if (!leaks) return;
    for (const viewer of [null, ...ids]) {
      const view = viewer === null ? game.viewForHost(state) : game.viewForPlayer(state, viewer);
      const text = JSON.stringify(view);
      const leak = findLeak(game, state, ids, viewer, text);
      check(!leak, `${viewer ?? "The projector"} can see ${leak}'s secret in round ${state.round} (${state.phase})`);
      if (viewer === null) continue;
      const m = report.messages;
      m.full = Math.max(m.full, text.length);
      const old = seen.get(viewer);
      const now = JSON.parse(text) as Record<string, unknown>;
      if (old) {
        const patch = diffView(old, now);
        const size = JSON.stringify(patch).length;
        m.change = Math.max(m.change, size);
        m.changes++;
        m.bytes += size;
        const again = applyPatch(old, patch);
        for (const k of new Set([...Object.keys(now), ...Object.keys(again)]))
          check(JSON.stringify(again[k]) === JSON.stringify(now[k]), `Changes to "${k}" didn't add up`);
      }
      seen.set(viewer, now);
    }
  };

  report.start += scoresOf(state, state.groups.length).reduce((a, b) => a + b, 0);
  look();
  while (!game.isFinished(state)) {
    const { phase, round } = state;
    if (phase === "plan") {
      ids.forEach((id, i) => {
        if (state.phase !== "plan") return;
        const move = playBot(game.viewForPlayer(state, id), bots[i]);
        if (!move) return;
        const action = game.parseAction(JSON.parse(JSON.stringify(move)));
        check(action, `Not a move: ${JSON.stringify(move)}`);
        send({ type: "action", playerId: id, action });
        if (i === ids.length >> 1) look();
      });
      check(state.phase !== "plan", "Everyone moved, but someone's claim was refused");
    }
    now += 1000;
    const before = state;
    if (state.phase === phase && state.round === round) send({ type: "host", command: "skip" });
    if (before.phase === "resolve" && state.phase === "review") checkRound(before, state, planned, bots, report);
    look();
  }

  report.games++;
  if (state.full) report.full++;
  const land = scoreList(state);
  check(land.every((n, g) => n === state.players.filter((p) => p.group === g).reduce((sum, p) => sum + p.worth, 0)), "Players' land doesn't add up to their group's"); // prettier-ignore
  state.players.forEach((p, i) => {
    const t = report.skills[bots[i].skill];
    t.players++;
    t.score += p.worth;
  });
  return state;
}

/** Works out the round again from the claims alone, the slow and obvious way, and compares. */
function checkRound(
  before: State,
  after: State,
  planned: ReturnType<typeof buildSchedule>,
  bots: readonly { skill: Skill }[],
  report: Report,
) {
  const plan = planOf(before);
  check(JSON.stringify(plan) === JSON.stringify(planned[before.round - 1]), `Round ${before.round} isn't what the schedule says`); // prettier-ignore
  check(!before.zone || plan.zones, `Round ${before.round} has a zone too early`);
  check((before.zone?.planes.length ?? 1) === 1 || plan.zones === "band", `Round ${before.round} has a band too early`);
  const { claims, zone } = before.last!;
  const { half } = before;
  const sizes = claims.map((c) => {
    check(before.owner[indexOf(half, c.anchor)] === c.group, "A claim started from land its player doesn't own");
    check(c.planes.length === 1 || plan.wedge, "A wedge came too early");
    for (const h of c.planes) {
      check(plan.dashed || h.boundary === "solid", "A dashed fence came too early");
      check(plan.slopes === "full" || isBasic(h.dir), "A slope came too early");
    }
    return before.owner.filter((g, i) => {
      const p = pointAt(half, i);
      return g === FREE && inReach(c.anchor, p, c.reach) && satisfiesAll(c.planes, p) && !isFlooded(zone, p);
    }).length;
  });
  before.owner.forEach((g, i) => {
    const p = pointAt(half, i);
    const now = after.owner[i];
    if (g !== FREE) return check(now === g, `Owned land changed hands at (${p.join()})`);
    const on = claims.flatMap((c, k) => (inReach(c.anchor, p, c.reach) && satisfiesAll(c.planes, p) && !isFlooded(zone, p) ? [k] : [])); // prettier-ignore
    const least = Math.min(...on.map((k) => sizes[k]));
    const groups = new Set(on.filter((k) => sizes[k] === least).map((k) => claims[k].group));
    const want = groups.size === 1 ? [...groups][0] : FREE;
    check(now === want, `(${p.join()}) went to ${now}, not ${want}`);
    const boomed = now !== FREE && zone?.kind === "boom" && satisfiesAll(zone.planes, p);
    check(after.value[i] === (boomed ? Math.min(7, before.value[i] + 2) : before.value[i]), `(${p.join()}) has the wrong value`); // prettier-ignore
  });
  const scores = scoresOf(before, before.groups.length);
  scoreList(after).forEach((n, g) => check(n === scores[g] + after.groups[g].gain, `Group ${g}'s gain is wrong`));

  report.rounds++;
  const r = resolveRound(before, zone, claims);
  check(
    r.claims.every((c, k) => c.cells.length === sizes[k]),
    "A claim's size is wrong",
  );
  for (const c of r.contests) {
    report.contested.points += c.cells.length;
    if (c.winner === null) report.contested.tied += c.cells.length;
    else if (c.claims.every((k) => k === c.winner || r.claims[k].group === r.claims[c.winner!].group || sizes[k] > sizes[c.winner!])) report.contested.tighter += c.cells.length; // prettier-ignore
  }
  r.claims.forEach((c, k) => {
    const t = report.skills[bots[c.seat].skill];
    t.claims++;
    t.claimed += c.cells.length;
    t.won += c.won.length;
    report.claims++;
    if (!c.won.length) report.wasted++;
    report.sizes.push(c.cells.length);
    if (misread(before, zone, claims[k], claims[k].reach)) t.misread++;
    claims[k].planes.forEach((h, i) => {
      report.fences[h.boundary]++;
      if (i) report.fences.second++;
    });
  });
  check(claims.length === inRound(before).length, "Somebody's claim is missing");
  const free = (report.free[before.round - 1] ??= { sum: 0, games: 0 });
  free.sum += after.owner.filter((g) => g === FREE).length / after.owner.length;
  free.games++;
}

export function runGames(options: GameOptions, games: number): Report {
  const report = emptyReport();
  for (let i = 0; i < games; i++) {
    // Reading every message is slow, so do it for the first few.
    const game = { ...options, seed: options.seed + i, leaks: options.leaks ?? i < 3 };
    const end = playGame(game, report);
    // The first game again, to be sure the seed decides everything.
    if (i === 0) check(JSON.stringify(playGame(game, emptyReport())) === JSON.stringify(end), "The same seed played out differently"); // prettier-ignore
  }
  const from = performance.now();
  const end = playGame({ ...options, players: 40, teams: 0, leaks: false, config: { ...options.config, arenaMode: "arena" } }, emptyReport()); // prettier-ignore
  report.arena = { players: 40, ms: performance.now() - from, rounds: end.round };
  return report;
}

export function describe(r: Report): string {
  const percent = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : "–");
  const mean = (a: number, b: number) => (b ? (a / b).toFixed(1) : "–");
  const line = (cells: string[]) => `  ${cells.map((c, i) => (i ? c.padStart(12) : c.padEnd(10))).join("")}`;
  const sizes = [...r.sizes].sort((a, b) => a - b);
  const at = (q: number) => sizes[Math.floor(q * (sizes.length - 1))] ?? 0;
  const { contested: c, fences: f, messages: m } = r;
  const players = SKILLS.reduce((sum, s) => sum + r.skills[s].players, 0);
  return [
    `Balance over ${r.games} ${r.games === 1 ? "game" : "games"} (${r.rounds} rounds)`,
    line(["", "score", "claim size", "points won", "kept", "misread zone"]),
    ...SKILLS.filter((s) => r.skills[s].players).map((s) => {
      const t = r.skills[s];
      return line([s, mean(t.score, t.players), mean(t.claimed, t.claims), mean(t.won, t.claims), percent(t.won, t.claimed), percent(t.misread, t.claims)]); // prettier-ignore
    }),
    `  Start      ${mean(r.start, players)} each`,
    `  Sizes      ${[0, 0.25, 0.5, 0.75, 1].map(at).join(" / ")} (least, quarter, half, three quarters, most)`,
    `  Contested  ${c.points} points: ${percent(c.tighter, c.points - c.tied)} of those won went to the smaller claim, ${percent(c.tied, c.points)} tied`,
    `  Wasted     ${percent(r.wasted, r.claims)} of claims won nothing`,
    `  Fences     ${percent(f.solid, f.solid + f.dashed)} solid, ${percent(f.dashed, f.solid + f.dashed)} dashed, ${percent(f.second, r.claims)} of claims used two`,
    `  Free land  ${r.free.map((x, i) => `R${i + 1} ${percent(x.sum, x.games)}`).join(", ")}${r.full ? `. ${r.full} of ${r.games} games filled the map early` : ""}`,
    `  Messages   biggest whole view ${m.full} bytes, biggest change ${m.change}, average change ${mean(m.bytes, m.changes)}`,
    ...(r.arena ? [`  Arena      ${r.arena.players} bots on one map finished ${r.arena.rounds} rounds in ${(r.arena.ms / 1000).toFixed(1)} s`] : []), // prettier-ignore
  ].join("\n");
}
