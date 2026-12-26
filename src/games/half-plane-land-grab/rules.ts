/** How the game moves. Pure: time and chance come in from outside, and nothing here waits for an animation. */
import { streamFor, type HalfPlane } from "../../core/math";
import type { GameContext, GameEvent, GamePlayer, GameStep } from "../../multiplayer/game";
import { botOf, playBot, thinkMs, type Skill } from "./bots";
import {
  FREE,
  indexOf,
  isBasic,
  isDirection,
  MAX_GROUPS,
  onMap,
  packPlanes,
  reachCounts,
  scoresOf,
  type Claim,
  type Point,
} from "./map";
import { applyRound, resolveRound } from "./resolve";
import { lateSpot, plotOf } from "./setup";
import { showMs } from "./show";
import {
  hasTeams,
  inRound,
  isLocked,
  planOf,
  playerOf,
  present,
  type Draft,
  type Group,
  type Phase,
  type Player,
  type State,
} from "./state";
import { viewForPlayer } from "./views";
import { makeZone } from "./zones";

export type Action =
  /** What a player has set up so far. It counts if time runs out before they lock it in. */
  | { type: "draft"; round: number; claim: Claim }
  | { type: "lock"; round: number; claim: Claim }
  /** Change your mind, while others are still thinking. */
  | { type: "unlock"; round: number };

/** What the teacher can press on the projector. */
export type Choice = { type: "next" } | { type: "calm"; on: boolean };

/** Caps. The teacher can move on at any time. */
const INTRO_MS = 30_000;
const REVIEW_MS = 20_000;
export const MAX_BOTS = 12;
export const MAX_SEATS = 40;

// ---------- Setting up ----------

export const newPlayer = ({ id, name }: Pick<GamePlayer, "id" | "name">, seat: number, group: number, since: number): Player => ({
  id,
  name,
  seat,
  group,
  here: true,
  hq: null,
  since,
  worth: 0,
  won: 0,
  wonWorth: 0,
  claimed: 0,
  boom: 0,
  contested: 0,
  best: 0,
}); // prettier-ignore

const BOT_NAMES = "Ada Blaise Carl Dot Emmy Fibo Gauss Hypatia Isaac Jade Kepler Lovelace".split(" ");
export const botNamed = (i: number) => ({ id: `bot-${i + 1}`, name: `Bot ${BOT_NAMES[i]}` });

/** Enough different names for 40 players in pairs. The first eight are the lobby's own. */
const TEAMS = "Comets Foxes Owls Rockets Tigers Whales Hawks Wolves Bears Otters Lynxes Ravens Storms Cobras Herons Bisons Moose Pandas Sharks Geckos".split(" "); // prettier-ignore

/**
 * Who plays for whom. Teams from the lobby are kept. Otherwise `teamSize` splits everyone, bots too, into teams of
 * about that many. Without either, each player is a group of their own.
 */
export function formGroups(
  players: readonly (GamePlayer & { bot?: true; skill?: Skill })[],
  teamSize: number,
  reach: number,
): { players: Player[]; groups: Group[] } {
  const given = [...new Set(players.flatMap((p) => p.teamId ?? []))];
  const wanted = given.length ? given.length : teamSize ? Math.max(1, Math.round(players.length / teamSize)) : 0;
  // Bots need somebody to play against, even if every student is on one team.
  const count = wanted === 1 && players.length > 1 ? 2 : wanted;
  if (!count) {
    return {
      players: players.map((p, i) => ({ ...newPlayer(p, i, i, 1), ...(p.bot && { bot: p.bot, skill: p.skill }) })),
      groups: players.map(() => ({ reach, gain: 0 })),
    };
  }
  const names = [...given, ...TEAMS.filter((t) => !given.includes(t))].slice(0, count);
  const sizes = names.map((t) => players.filter((p) => p.teamId === t).length);
  return {
    players: players.map((p, i) => {
      let g = p.teamId === undefined ? -1 : names.indexOf(p.teamId);
      if (g < 0) {
        g = sizes.indexOf(Math.min(...sizes));
        sizes[g]++;
      }
      return { ...newPlayer(p, i, g, 1), ...(p.bot && { bot: p.bot, skill: p.skill }) };
    }),
    groups: names.map((team) => ({ team, reach, gain: 0 })),
  };
}

export const scoreList = (s: State) => scoresOf(s, s.groups.length);

/** One more step of reach for anyone with at most half the leader's land. */
function reaches(s: State): number[] {
  const scores = scoreList(s);
  const most = Math.max(...scores);
  return scores.map((n) => s.settings.reach + (s.settings.underdog && 2 * n <= most ? 1 : 0));
}

/** Can anyone still claim anything? */
function anythingLeft(s: State): boolean {
  if (s.players.some((p) => !p.gone && !p.hq) && s.owner.includes(FREE)) return true;
  const active = new Set(present(s).map((p) => p.group));
  const near = reachCounts(s, reaches(s).map((r, g) => (active.has(g) ? r : 0))); // prettier-ignore
  return s.owner.some((g, i) => g === FREE && near[i] > 0);
}

export function startRound(s: State, round: number, now: number): State {
  const plan = s.plan[round - 1];
  const owner = [...s.owner];
  const taken = s.players.flatMap((p) => (p.hq ? [p.hq] : []));
  const players = s.players.map((p) => {
    if (p.hq || p.gone) return p;
    const rng = streamFor(`late:${round}:${p.seat}`, s.seed);
    const hq = lateSpot(s.half, owner, taken, s.groups[p.group].center, rng);
    if (!hq) return p;
    taken.push(hq);
    let worth = p.worth;
    for (const i of plotOf(s.half, hq))
      if (owner[i] === FREE) {
        owner[i] = p.group;
        worth += s.value[i];
      }
    return { ...p, hq, worth, since: round };
  });
  const seated = { ...s, owner, players };
  const reach = reaches(seated);
  const rng = streamFor(`zone:${round}`, s.seed);
  // One kind, then the other, so both turn up. Which is first is up to chance.
  const first = streamFor("zones", s.seed)() < 0.5 ? 0 : 1;
  const zone = plan.zones
    ? makeZone(seated, reach, { kind: (round + first) % 2 ? "flood" : "boom", band: plan.zones === "band" && rng() < 0.6, rng }) // prettier-ignore
    : null;
  const next: State = {
    ...seated,
    round,
    groups: s.groups.map((g, i) => ({ ...g, reach: reach[i], gain: 0 })),
    zone,
    claims: {},
    beat: 0,
  };
  return plan.intros.length ? { ...next, phase: "intro", endsAt: now + INTRO_MS } : startPlan(next, now);
}

const startPlan = (s: State, now: number): State => ({
  ...s,
  phase: "plan",
  endsAt: now + s.settings.claimMs,
  wake: Object.fromEntries(
    s.players.flatMap((p) =>
      p.bot ? [[p.id, now + thinkMs(p.skill, s.settings.claimMs, streamFor(`wake:${s.round}:${p.id}`, s.seed))]] : [],
    ),
  ),
});

// ---------- Moving on ----------

/** Nobody waits for the timer once everyone who is connected has locked in. */
function settle(s: State, now: number): State {
  const active = inRound(s).filter((p) => p.here);
  // Bots alone don't move the game on while every student is offline.
  if (s.phase !== "plan" || !active.some((p) => !p.bot) || !active.every((p) => isLocked(s, p.id))) return s;
  return next(s, now);
}

function reveal(s: State, now: number): State {
  const claims = inRound(s).flatMap((p) => {
    const c = s.claims[p.id];
    return c ? [{ seat: p.seat, group: p.group, reach: s.groups[p.group].reach, anchor: c.anchor, planes: c.planes }] : []; // prettier-ignore
  });
  const last = { round: s.round, land: { owner: s.owner, value: s.value }, zone: s.zone, claims };
  const r = resolveRound(s, s.zone, claims);
  const typical = claims.length ? Math.round(r.claims.reduce((n, c) => n + c.cells.length, 0) / claims.length) : null;
  return { ...s, phase: "resolve", last, typical, endsAt: now + showMs(r, !!s.zone) };
}

/** The show is over: the land changes hands. */
function award(s: State): State {
  const r = resolveRound(s, s.zone, s.last!.claims);
  const before = scoreList(s);
  const { owner, value } = applyRound(s, r);
  const after = scoresOf({ half: s.half, owner, value }, s.groups.length);
  return {
    ...s,
    owner,
    value,
    groups: s.groups.map((g, i) => ({ ...g, gain: after[i] - before[i] })),
    players: s.players.map((p) => {
      const c = r.claims.find((x) => x.seat === p.seat);
      if (!c) return p;
      return {
        ...p,
        worth: p.worth + c.worth,
        won: p.won + c.won.length,
        wonWorth: p.wonWorth + c.worth,
        claimed: p.claimed + c.cells.length,
        boom: p.boom + c.boom,
        contested: p.contested + c.contested.length,
        best: Math.max(p.best, c.won.length),
      };
    }),
  };
}

/** The next step. Timers, "everyone's done" and the teacher all come here. */
export function next(s: State, now: number): State {
  const go = (phase: Phase, endsAt: number | null, from = s): State => ({ ...from, phase, endsAt });
  switch (s.phase) {
    case "intro":
      return s.beat + 1 < planOf(s).intros.length
        ? { ...s, beat: s.beat + 1, endsAt: now + INTRO_MS }
        : startPlan({ ...s, beat: 0 }, now);
    case "plan":
      return reveal(s, now);
    case "resolve":
      return go("review", s.settings.autoAdvance ? now + REVIEW_MS : null, award(s));
    case "review":
      if (s.round === s.settings.rounds) return go("final", null);
      // Rounds in which nobody could do anything would be no fun.
      if (!anythingLeft(s)) return go("final", null, { ...s, full: true });
      return startRound(s, s.round + 1, now);
    case "final":
    case "over":
      return go("over", null);
  }
}

// ---------- What players do ----------

/** Why this claim isn't allowed, or null if it is. */
export function claimProblem(s: State, player: Player, { anchor, planes }: Claim): string | null {
  const plan = planOf(s);
  if (!onMap(s.half, anchor) || s.owner[indexOf(s.half, anchor)] !== player.group)
    return "Start your claim from land you own.";
  if (planes.length < 1 || planes.length > (plan.wedge ? 2 : 1)) return "One fence only this round.";
  for (const h of planes) {
    if (!onMap(s.half, h.stake)) return "That fence is off the map.";
    if (!isDirection(h.dir) || (plan.slopes === "basic" && !isBasic(h.dir))) return "That slope isn't open yet.";
    if (h.boundary === "dashed" && !plan.dashed) return "Dashed fences come later.";
  }
  return null;
}

function act(s: State, id: string, a: Action, now: number): GameStep<State> {
  const same = { state: s };
  const player = playerOf(s, id);
  if (a.round !== s.round || s.phase !== "plan" || !player || !inRound(s).includes(player)) return same;
  const mine = s.claims[id];
  const save = (draft: Draft): GameStep<State> => ({
    state: settle({ ...s, claims: { ...s.claims, [id]: draft } }, now),
  });
  if (a.type === "unlock") return mine?.locked ? save({ ...mine, locked: false }) : same;
  if (mine?.locked) return same;
  const why = claimProblem(s, player, a.claim);
  if (why) return a.type === "lock" ? { state: s, effects: [{ type: "note", to: id, text: why }] } : same;
  const locked = a.type === "lock";
  const { anchor, planes } = a.claim;
  if (!locked && mine && mine.anchor.join() === anchor.join() && packPlanes(mine.planes) === packPlanes(planes)) return same; // prettier-ignore
  return save({ anchor, planes, locked });
}

// ---------- Practice bots ----------

/** Once every student has locked in, the bots stop taking their time. */
const HURRY = 4;

/** Practice bots play through the same views and moves as everyone else. */
function runBots(s: State, now: number): State {
  if (s.phase !== "plan") return s;
  const waiting = s.players.filter((p) => p.bot && !isLocked(s, p.id));
  if (!waiting.length) return s;
  const start = s.endsAt! - s.settings.claimMs;
  const hurry = inRound(s).every((p) => p.bot || !p.here || isLocked(s, p.id)) ? HURRY : 1;
  let out = s;
  let moves = 0;
  for (const bot of waiting) {
    // One at a time, so the projector never stutters.
    if (moves >= 1 || out.phase !== "plan") break;
    if (now - start < ((s.wake[bot.id] ?? start) - start) / hurry) continue;
    moves++;
    const rng = streamFor(`bot:${bot.id}:${s.round}`, s.seed);
    const { skill = "average" } = bot;
    const action = playBot(viewForPlayer(out, bot.id), { ...botOf(bot.seat, s.seed), skill, rng });
    if (action) out = act(out, bot.id, action, now).state;
  }
  return out;
}

export function reduce(s: State, e: GameEvent<Action>, { now }: GameContext): GameStep<State> {
  if (s.phase === "over") return { state: s };
  switch (e.type) {
    case "action":
      return act(s, e.playerId, e.action, now);
    case "tick":
      return { state: s.endsAt !== null && now >= s.endsAt ? next(s, now) : runBots(s, now) };
    case "host": {
      if (e.command === "skip") return { state: next(s, now) };
      if (e.command === "end") return { state: { ...(s.phase === "resolve" ? award(s) : s), phase: "over", endsAt: null } }; // prettier-ignore
      if (e.command !== "choose") return { state: s };
      const c = e.choice as { type?: unknown; on?: unknown } | null;
      if (c?.type === "next") return { state: next(s, now) };
      if (c?.type === "calm" && typeof c.on === "boolean" && c.on !== s.calm) return { state: { ...s, calm: c.on } };
      return { state: s };
    }
    case "join": {
      const { id, name } = e.player;
      const known = playerOf(s, id);
      const update = (p: Player): GameStep<State> => ({
        state: { ...s, players: s.players.map((o) => (o.id === id ? p : o)) },
      });
      if (known && !known.gone) return known.here && known.name === name ? { state: s } : update({ ...known, name, here: true }); // prettier-ignore
      return { state: seatLate(s, e.player) };
    }
    case "leave": {
      const players = s.players.map((p) =>
        p.id !== e.playerId ? p : { ...p, here: false, ...(e.gone && { gone: true as const }) },
      );
      return { state: settle({ ...s, players }, now) };
    }
  }
}

/** Someone new. They get their land when the next round starts. */
function seatLate(s: State, joining: GamePlayer): State {
  const seat = s.players.length;
  // A seat that was given up keeps its land on the map, under an id nobody has.
  const others = s.players.map((p) => (p.id === joining.id ? { ...p, id: `${p.id}/${p.seat}` } : p));
  const seatIn = (group: number, groups = s.groups): State => ({
    ...s,
    groups,
    players: [...others, newPlayer(joining, seat, group, s.round + 1)],
  });
  if (hasTeams(s)) {
    const named = s.groups.findIndex((g) => g.team === joining.teamId);
    if (named >= 0) return seatIn(named);
    const sizes = s.groups.map((_, g) => present(s).filter((p) => p.group === g).length);
    return seatIn(sizes.indexOf(Math.min(...sizes)));
  }
  if (s.groups.length < MAX_GROUPS) return seatIn(s.groups.length, [...s.groups, { reach: s.settings.reach, gain: 0 }]);
  // After dozens of departures, take over the land of someone who left.
  return seatIn(s.players.find((p) => p.gone)?.group ?? 0);
}

/** Points for the platform: the land each player brought in. A team's add up to its score. */
export const scores = (s: State) =>
  Object.fromEntries(present(s).flatMap((p) => (p.bot ? [] : [[p.id, p.worth] as const])));

/** Kept next to the action type: anything a browser sends goes through here first. */
export function parseAction(raw: unknown): Action | null {
  const a = raw as Record<string, unknown> | null;
  if (!a || typeof a !== "object" || !Number.isInteger(a.round)) return null;
  const round = a.round as number;
  if (a.type === "unlock") return { type: "unlock", round };
  if (a.type !== "draft" && a.type !== "lock") return null;
  const claim = parseClaim(a.claim);
  return claim && { type: a.type, round, claim };
}

const parsePoint = (raw: unknown): Point | null =>
  Array.isArray(raw) && raw.length === 2 && raw.every((n) => Number.isInteger(n) && Math.abs(n as number) <= 30)
    ? [(raw[0] as number) + 0, (raw[1] as number) + 0]
    : null;

function parseClaim(raw: unknown): Claim | null {
  const c = raw as { anchor?: unknown; planes?: unknown } | null;
  const anchor = parsePoint(c?.anchor);
  if (!anchor || !Array.isArray(c?.planes) || c.planes.length < 1 || c.planes.length > 2) return null;
  const planes = (c.planes as unknown[]).flatMap((h): HalfPlane[] => {
    const { stake: at, dir, side, boundary } = (h ?? {}) as Record<string, unknown>;
    const stake = parsePoint(at);
    const { rise, run } = (dir ?? {}) as { rise?: number; run?: number };
    if (!stake || rise === undefined || run === undefined || !isDirection({ rise, run })) return [];
    if ((side !== 1 && side !== -1) || (boundary !== "solid" && boundary !== "dashed")) return [];
    return [{ stake, dir: { rise: rise + 0, run }, side, boundary }];
  });
  return planes.length === c.planes.length ? { anchor, planes } : null;
}
