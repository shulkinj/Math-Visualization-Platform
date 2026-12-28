/**
 * One pod's game: a board, its seats and its own turns. It knows nothing of the other pods, and nothing here can name
 * one, so pods run at their own speeds and can't affect each other. All its chance comes from its own seed and the
 * turn number, never from when things happen.
 */
import { pick, streamFor } from "../../core/math";
import type { Tier } from "../../multiplayer/pods";
import { type Block, type BoardMap, type Direction, type Move, safeRolls, standing } from "./board";
import type { Skill } from "./bots";
import { placeAfter, type Resolution, resolveTurn, type Step } from "./resolve";
import { solve } from "./solve";

export const WAITS = 3;
export const DOCK_POINTS = 3;
/** For being first or second in the pod to finish a lap. */
export const LAP_BONUS = [2, 1];
/** How many moves ahead anyone can plan. */
export const PLAN_MAX = 3;
/** Once the last person has planned a move, this long to take it back, or to add another. */
export const GRACE_MS = 700;
/** A turn's clock allows this much for watching the last one. A turn never goes sooner than `watchMs`. */
export const REVEAL_MS = 2500;
const HIGHLIGHTS = 3;

/** Why a block did what it did, when the player didn't choose it. */
export type How = "timeout" | "nudged" | "drone";
export interface TurnStep extends Step {
  how?: How;
  /** For a dock: the points, bonus included, and which lap it was. */
  points?: number;
  lap?: number;
}
/** Everything that happened in a turn, for the reveal. */
export interface Trace extends Resolution {
  turn: number;
  steps: TurnStep[];
}

export interface Seat {
  /** Null for a drone, which fills an empty seat. */
  player: string | null;
  bot?: Skill;
  at: Block | null;
  waits: number;
  /** The turn of each dock. */
  docks: number[];
  points: number;
  /** What it will do this turn and after, soonest first. Only its player may see it. */
  plan: Move[];
  /** When the first of those was chosen. */
  plannedAt: number;
  /** Goes up whenever something upsets the plan, so an addition to the old one that arrives late is ignored. */
  run: number;
  /** How many planned moves a bump threw away last turn, besides the one that bounced. */
  dropped: number;
  /** They've lost their connection, so nobody waits for them. */
  away: boolean;
  bumps: number;
  falls: number;
  nudges: number;
}

export interface Pod {
  id: number;
  name: string;
  tier: Tier | null;
  championship: boolean;
  level: number;
  seed: number;
  map: BoardMap;
  /** The fewest rolls from start to goal. */
  dstar: number;
  cap: number;
  turnMs: number;
  /** 0 before the round starts, then the turn being chosen. After the last it stays there. */
  turn: number;
  /** When this turn started, on the game's clock. */
  since: number;
  pausedAt: number | null;
  /** This is the last turn, because the round is out of time. */
  closing: boolean;
  over: boolean;
  seats: Seat[];
  last: Trace | null;
  /** Its most exciting turns, for the waiting room. */
  best: Trace[];
}

export type PodEvent =
  | { type: "start" }
  | { type: "add"; player: string; run: number; move: Move }
  /** Takes back the last planned move, or all of them. */
  | { type: "undo" | "clear"; player: string; run: number }
  | { type: "away"; player: string; away: boolean }
  | { type: "tick" }
  /** Go now, as if time were up. */
  | { type: "resolve" }
  | { type: "pause" }
  | { type: "resume" }
  /** Stop after this turn. */
  | { type: "close" }
  | { type: "end" };

export interface PodSetup {
  id: number;
  name: string;
  tier: Tier | null;
  championship: boolean;
  level: number;
  seed: number;
  map: BoardMap;
  turnMs: number;
  /** One for each slot of the map. */
  seats: readonly { player: string | null; bot?: Skill; away?: boolean }[];
}

export function makePod({ seats, ...setup }: PodSetup): Pod {
  const { dstar } = solve(setup.map, 0)!;
  return {
    ...setup,
    dstar,
    cap: 2 * dstar + 6,
    turn: 0,
    since: 0,
    pausedAt: null,
    closing: false,
    over: false,
    seats: seats.map(({ player, bot, away = false }, slot) => ({
      player,
      ...(bot && { bot }),
      at: standing(setup.map.slots[slot].start),
      waits: WAITS,
      docks: [],
      points: 0,
      plan: [],
      plannedAt: 0,
      run: 0,
      dropped: 0,
      away,
      bumps: 0,
      falls: 0,
      nudges: 0,
    })),
    last: null,
    best: [],
  };
}

export const isPlaying = (p: Pod) => p.turn > 0 && !p.over;
/** When the turn ends by itself. Null while it's paused or not being played. */
export const deadlineOf = (p: Pod) => (isPlaying(p) && p.pausedAt === null ? p.since + REVEAL_MS + p.turnMs : null);
/** Does this seat have a move to choose this turn? */
export const chooses = (s: Seat) => s.player !== null && s.at !== null;
export const seatOf = (p: Pod, player: string) => p.seats.findIndex((s) => s.player === player);

/** How long the last turn takes to watch. The next can't go until it's been seen. */
export function watchMs(last: Trace | null): number {
  if (!last) return 0;
  const long = last.steps.some((s) => s.end === "fell" || s.end === "docked");
  return (long ? 1700 : 1000) + 150 * Math.max(0, last.waves.length - 1);
}

/** Everyone the turn is waiting for has planned a move, and the last turn has been seen. */
function ready(p: Pod, now: number): boolean {
  if (now >= p.since + REVEAL_MS + p.turnMs) return true;
  if (now < p.since + watchMs(p.last)) return false;
  const people = p.seats.filter((s) => s.player !== null && !s.bot);
  // If all its students have lost their connection, leave them the whole clock to come back.
  if (people.length > 0 && people.every((s) => s.away)) return false;
  const here = p.seats.filter((s) => chooses(s) && !s.away);
  // With everyone off the board there's nothing to wait for.
  return here.every((s) => s.plan.length > 0 && (s.bot || now >= s.plannedAt + GRACE_MS));
}

export function reducePod(p: Pod, e: PodEvent, now: number): Pod {
  if (e.type === "away") {
    const slot = seatOf(p, e.player);
    if (slot < 0 || p.seats[slot].away === e.away) return p;
    return withSeat(p, slot, { away: e.away });
  }
  if (e.type === "start") return p.turn ? p : { ...p, turn: 1, since: now };
  if (!isPlaying(p)) return p;
  switch (e.type) {
    case "end":
      return { ...p, over: true, pausedAt: null, seats: p.seats.map((s) => ({ ...s, plan: [] })) };
    case "close":
      return p.closing ? p : { ...p, closing: true };
    case "pause":
      return p.pausedAt === null ? { ...p, pausedAt: now } : p;
    case "resume":
      return p.pausedAt === null ? p : { ...p, since: p.since + now - p.pausedAt, pausedAt: null };
    case "resolve":
      return resolvePod(p, now);
    case "tick":
      return p.pausedAt === null && ready(p, now) ? resolvePod(p, now) : p;
    case "add":
    case "undo":
    case "clear": {
      const slot = seatOf(p, e.player);
      const seat = p.seats[slot];
      if (!seat || e.run !== seat.run || p.pausedAt !== null) return p;
      const { plan } = seat;
      if (e.type !== "add")
        return plan.length ? withSeat(p, slot, { plan: e.type === "undo" ? plan.slice(0, -1) : [] }) : p;
      if (plan.length >= PLAN_MAX) return p;
      if (e.move === "wait" && plan.filter((m) => m === "wait").length >= seat.waits) return p;
      const next = withSeat(p, slot, { plan: [...plan, e.move], ...(!plan.length && { plannedAt: now }) });
      return ready(next, now) ? resolvePod(next, now) : next;
    }
  }
}

const withSeat = (p: Pod, slot: number, change: Partial<Seat>): Pod => ({
  ...p,
  seats: p.seats.map((s, i) => (i === slot ? { ...s, ...change } : s)),
});

/** What's left of a plan. A bump, a fall or a dock clears it, since the rest was planned from somewhere else. */
function nextPlan(s: Seat, step: Step, how?: How): Pick<Seat, "plan" | "run" | "dropped"> {
  // Someone off the board plans from their start, and none of it is used up until they're back.
  if (!s.at) return { plan: s.plan, run: s.run, dropped: 0 };
  const upset = step.end !== "moved" && step.end !== "stayed";
  return {
    plan: upset ? [] : s.plan.slice(1),
    run: upset || how === "nudged" ? s.run + 1 : s.run,
    dropped: step.end === "bounced" ? Math.max(0, s.plan.length - 1) : 0,
  };
}

/** What a block does when nobody chose for it. */
function decide(p: Pod, slot: number): { move: Move; how?: How } {
  const s = p.seats[slot];
  if (s.at && s.player !== null) {
    if (s.plan.length) return { move: s.plan[0] };
    if (s.waits > 0) return { move: "wait", how: "timeout" };
  }
  const safe = s.at ? safeRolls(p.map, s.at) : [];
  const how = s.player === null ? "drone" : "nudged";
  return { move: safe.length ? pick(streamFor(`${how}:${p.turn}:${slot}`, p.seed), safe) : "wait", how };
}

function resolvePod(p: Pod, now: number): Pod {
  const chosen = p.seats.map((_, slot) => decide(p, slot));
  const { steps, waves } = resolveTurn(
    p.map,
    p.seats.map((s, slot) => {
      const { move } = chosen[slot];
      return { slot, at: s.at, roll: move === "wait" ? null : (move as Direction), docks: s.player !== null };
    }),
  );
  const traced = steps.map((step): TurnStep => {
    const seat = p.seats[step.slot];
    const { how } = chosen[step.slot];
    const out: TurnStep = seat.at && how ? { ...step, how } : { ...step };
    if (step.end !== "docked") return out;
    // Everyone who finished this lap on an earlier turn is ahead, and ties share a rank.
    const lap = seat.docks.length + 1;
    const ahead = p.seats.filter((o) => o.docks.length >= lap).length;
    return { ...out, lap, points: DOCK_POINTS + (LAP_BONUS[ahead] ?? 0) };
  });
  const last: Trace = { turn: p.turn, steps: traced, waves };
  const over = p.closing || p.turn >= p.cap;
  return {
    ...p,
    seats: p.seats.map((s, slot) => {
      const { move, how } = chosen[slot];
      const step = traced[slot];
      const count = (end: Step["end"]) => (step.end === end ? 1 : 0);
      return {
        ...s,
        at: placeAfter(step),
        waits: s.waits - (s.player !== null && s.at && move === "wait" && s.waits > 0 ? 1 : 0),
        docks: step.lap ? [...s.docks, p.turn] : s.docks,
        points: s.points + (step.points ?? 0),
        ...nextPlan(s, step, how),
        bumps: s.bumps + count("bounced"),
        falls: s.falls + count("fell"),
        nudges: s.nudges + (how === "nudged" && s.at ? 1 : 0),
      };
    }),
    last,
    best: [...p.best, last]
      .filter((t) => excitement(t) > 0)
      .sort((a, b) => excitement(b) - excitement(a) || a.turn - b.turn)
      .slice(0, HIGHLIGHTS),
    turn: over ? p.turn : p.turn + 1,
    since: now,
    pausedAt: p.pausedAt === null ? null : now,
    over,
  };
}

/** Docks, falls and bumps that knock on are worth seeing again. */
export const excitement = ({ steps, waves }: Resolution): number =>
  steps.reduce((n, s) => n + (s.end === "docked" ? 4 : s.end === "fell" ? 3 : 0), 0) +
  waves.reduce((n, w, i) => n + w.length * (i ? 2 : 1), 0);

/** Players in the pod, best first. Equal points share a place. */
export function placesIn(p: Pod): { player: string; points: number; docks: number; place: number }[] {
  const rows = p.seats.flatMap((s) => (s.player === null ? [] : [{ player: s.player, points: s.points, docks: s.docks.length }])); // prettier-ignore
  return rows
    .map((r) => ({ ...r, place: 1 + rows.filter((o) => o.points > r.points).length }))
    .sort((a, b) => a.place - b.place);
}
