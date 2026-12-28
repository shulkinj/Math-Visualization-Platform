/** How the game moves. Pure: time and chance come in from outside. */
import { packZone, run, tally, unpackZone, WILD, ZONE } from "../../core/life";
import { shuffle, streamFor } from "../../core/math";
import type { GameContext, GameEvent, GamePlayer, GameStep } from "../../multiplayer/game";
import { quietOnes, storiesOf } from "./debrief";
import { colorsOf, EMPTY, FIRST, gridFor, plant } from "./layout";
import { runMs } from "./show";
import { hasTeams, inRound, isLocked, playerOf, present, type Group, type Phase, type Played, type Player, type State } from "./state"; // prettier-ignore

export type Action =
  /** Done looking at this phase: the introduction, or anything else that waits when there's no teacher to move on. */
  | { type: "ready"; phase: Phase }
  /** What a player has placed so far. It counts if time runs out before they lock it in. */
  | { type: "draft"; round: number; cells: string }
  | { type: "lock"; round: number; cells: string }
  /** Change your mind, while others are still placing. */
  | { type: "unlock"; round: number };

/** Caps. The teacher can move on at any time. */
const INTRO_MS = 120_000;
const REVIEW_MS = 90_000;
export const MAX_CELLS = 12;

const NOTHING = packZone([]);

// ---------- Setting up ----------

/** The lobby's own names, in its order, for teams made here. */
const TEAMS = ["Comets", "Foxes", "Owls", "Rockets", "Tigers", "Whales"];
/** With this many players, one color each is too many to follow. */
const CROWD = 8;

const newPlayer = ({ id, name }: GamePlayer, seat: number, group: number): Player => ({
  id,
  name,
  seat,
  group,
  here: true,
  score: 0,
  best: 0,
  away: 0,
  still: 0,
  rise: 0,
});

/** Teams from the lobby win over the option. Without either, each player is a group of their own. */
export function formGroups(players: readonly GamePlayer[], option: string): { players: Player[]; groups: Group[] } {
  const given = [...new Set(players.flatMap((p) => p.teamId ?? []))];
  const wanted = option === "auto" ? (players.length >= CROWD ? 4 : 0) : option === "off" ? 0 : Number(option);
  const names = given.length ? given : TEAMS.slice(0, Math.min(wanted, players.length));
  if (names.length < 2 && !given.length)
    return { players: players.map((p, i) => newPlayer(p, i, i)), groups: players.map(() => ({})) };
  const sizes = names.map((t) => players.filter((p) => p.teamId === t).length);
  return {
    players: players.map((p, i) => {
      let g = p.teamId === undefined ? -1 : names.indexOf(p.teamId);
      if (g < 0) {
        g = sizes.indexOf(Math.min(...sizes));
        sizes[g]++;
      }
      return newPlayer(p, i, g);
    }),
    groups: names.map((team) => ({ team })),
  };
}

/** Wild cells go in the middle 6 by 6 of a zone, where they get in everyone's way. */
export function wildCells(count: number, rng: () => number): number[] {
  const middle = Array.from({ length: (ZONE - 2) ** 2 }, (_, i) => {
    const side = ZONE - 2;
    return (1 + Math.floor(i / side)) * ZONE + 1 + (i % side);
  });
  return shuffle(rng, middle).slice(0, count);
}

/** A fresh board: new wild cells, and everyone in a different zone. */
export function deal(s: State, round: number): State {
  const seats = present(s).map((p) => p.seat);
  const grid = gridFor(seats.length);
  const spots = [...seats, ...Array.from({ length: grid.cols * grid.rows - seats.length }, () => EMPTY)];
  return {
    ...s,
    ...grid,
    round,
    places: shuffle(streamFor(`zones:${round}`, s.seed), spots),
    wild: packZone(wildCells(s.settings.wild, streamFor(`wild:${round}`, s.seed))),
    placed: {},
  };
}

export const startIntro = (s: State, now: number): State => ({ ...s, phase: "intro", endsAt: now + INTRO_MS });
const startPlacing = (s: State, now: number): State => ({ ...s, phase: "place", endsAt: now + s.settings.placeMs });

// ---------- Moving on ----------

/** Phases that end once everyone says they're ready. After the introduction, only in a game that runs itself. */
export const asksReady = (s: State) =>
  s.phase === "intro" || (s.settings.autoAdvance && (s.phase === "review" || s.phase === "final"));

/** Nobody waits for the timer once everyone who is connected is done. */
function settle(s: State, now: number): State {
  const asks = asksReady(s);
  if (!asks && s.phase !== "place") return s;
  const active = (asks ? present(s) : inRound(s)).filter((p) => p.here);
  const done = (p: Player) => (asks ? s.ready.includes(p.id) : isLocked(s, p.id));
  return active.length && active.every(done) ? next(s, now) : s;
}

/** Work out the whole run, from what was planted. */
export function playOut(s: State): Played {
  const { cols, rows, places, wild, settings } = s;
  const bySeat = new Map(s.players.map((p) => [p.seat, p]));
  const planted = places.map((seat) => s.placed[bySeat.get(seat)?.id ?? ""]?.cells ?? NOTHING);
  const planting = { cols, rows, places, planted, wild };
  const colors = colorsOf(places, (seat) => bySeat.get(seat)!.group);
  const frames = run(plant(planting), colors, settings.generations);
  const roster = s.players.map((p): [string, number, number] => [p.name, p.group, p.score]);
  const still = places.map(() => 0);
  for (const q of quietOnes(frames)) still[q.place] += q.size;
  return {
    ...planting,
    held: tally(frames[settings.generations], places.length + FIRST - 1).slice(FIRST),
    away: storiesOf({ cols, rows, places, roster }, frames).map((story) => story.away),
    still,
    wildHeld: tally(frames[settings.generations], WILD)[WILD],
  };
}

/** The run is over: everyone scores the cells they hold. */
function award(s: State): State {
  const { places, held, away, still } = s.last!;
  return {
    ...s,
    players: s.players.map((p) => {
      const place = places.indexOf(p.seat);
      if (place < 0) return p;
      const n = held[place];
      return {
        ...p,
        score: p.score + n,
        best: Math.max(p.best, n),
        away: p.away + away[place],
        still: p.still + still[place],
        rise: Math.max(p.rise, p.held === undefined ? 0 : n - p.held),
        held: n,
      };
    }),
  };
}

/** The next step. Timers, "everyone's done" and the teacher all come here. */
export const next = (s: State, now: number): State => ({ ...following(s, now), ready: [] });

function following(s: State, now: number): State {
  const look = s.settings.autoAdvance ? now + REVIEW_MS : null;
  switch (s.phase) {
    case "intro":
      // Dealt again, so that anyone who joined during the introduction has a zone.
      return startPlacing(deal(s, 1), now);
    case "place":
      return { ...s, phase: "run", last: playOut(s), endsAt: now + runMs(s.settings.generations) };
    case "run":
      return { ...award(s), phase: "review", endsAt: look };
    case "review":
      if (s.round >= s.settings.rounds) return { ...s, phase: "final", endsAt: look };
      return startPlacing(deal(s, s.round + 1), now);
    case "final":
    case "over":
      return { ...s, phase: "over", endsAt: null };
  }
}

// ---------- What players do ----------

/** Why these cells can't be placed, or null if they can. */
export function placementProblem(s: State, cells: readonly number[]): string | null {
  if (cells.length > s.settings.cells) return `You can place ${s.settings.cells} cells at most.`;
  const wild = unpackZone(s.wild)!;
  if (cells.some((i) => wild.includes(i))) return "Wild cells are in the way there.";
  return null;
}

function act(s: State, id: string, a: Action, now: number): GameStep<State> {
  const same = { state: s };
  const player = playerOf(s, id);
  if (!player || player.gone) return same;
  if (a.type === "ready") {
    if (a.phase !== s.phase || !asksReady(s) || s.ready.includes(id)) return same;
    return { state: settle({ ...s, ready: [...s.ready, id] }, now) };
  }
  if (a.round !== s.round || s.phase !== "place" || !s.places.includes(player.seat)) return same;
  const mine = s.placed[id];
  const save = (cells: string, locked: boolean): GameStep<State> => ({
    state: settle({ ...s, placed: { ...s.placed, [id]: { cells, locked } } }, now),
  });
  if (a.type === "unlock") return mine?.locked ? save(mine.cells, false) : same;
  if (mine?.locked) return same;
  const why = placementProblem(s, unpackZone(a.cells) ?? []);
  if (why) return a.type === "lock" ? { state: s, effects: [{ type: "note", to: id, text: why }] } : same;
  if (a.type === "draft" && (mine?.cells ?? NOTHING) === a.cells) return same;
  return save(a.cells, a.type === "lock");
}

export function reduce(s: State, e: GameEvent<Action>, { now }: GameContext): GameStep<State> {
  if (s.phase === "over") return { state: s };
  switch (e.type) {
    case "action":
      return act(s, e.playerId, e.action, now);
    case "tick":
      return { state: s.endsAt !== null && now >= s.endsAt ? next(s, now) : s };
    case "host": {
      if (e.command === "skip") return { state: next(s, now) };
      // A run that has started counts, even if the game is stopped partway through it.
      if (e.command === "end") return { state: { ...(s.phase === "run" ? award(s) : s), phase: "over", endsAt: null } };
      if (e.command === "choose" && (e.choice as { type?: unknown } | null)?.type === "next")
        return { state: next(s, now) };
      return { state: s };
    }
    case "join": {
      const { id, name } = e.player;
      const known = playerOf(s, id);
      if (!known) return { state: seatLate(s, e.player) };
      if (known.here && !known.gone && known.name === name) return { state: s };
      const { gone: _, ...rest } = known;
      return { state: { ...s, players: s.players.map((p) => (p === known ? { ...rest, name, here: true } : p)) } };
    }
    case "leave": {
      // Cells already placed stay on the board.
      const players = s.players.map((p) =>
        p.id !== e.playerId ? p : { ...p, here: false, ...(e.gone && { gone: true as const }) },
      );
      return { state: settle({ ...s, players }, now) };
    }
  }
}

/** Someone new. They get a zone when the next board is dealt. */
function seatLate(s: State, joining: GamePlayer): State {
  const seatIn = (group: number, groups = s.groups): State => ({
    ...s,
    groups,
    players: [...s.players, newPlayer(joining, s.players.length, group)],
  });
  if (!hasTeams(s)) return seatIn(s.groups.length, [...s.groups, {}]);
  const named = s.groups.findIndex((g) => g.team === joining.teamId);
  if (named >= 0) return seatIn(named);
  const sizes = s.groups.map((_, g) => present(s).filter((p) => p.group === g).length);
  return seatIn(sizes.indexOf(Math.min(...sizes)));
}

/** Points for the platform. A team's players add up to its score. */
export const scores = (s: State) => Object.fromEntries(present(s).map((p) => [p.id, p.score]));

const PHASES: readonly Phase[] = ["intro", "review", "final"];

/** Anything a browser sends goes through here first. What depends on the round is checked in `reduce`. */
export function parseAction(raw: unknown): Action | null {
  const a = raw as Record<string, unknown> | null;
  if (!a || typeof a !== "object") return null;
  if (a.type === "ready") return PHASES.includes(a.phase as Phase) ? { type: "ready", phase: a.phase as Phase } : null;
  if (!Number.isInteger(a.round)) return null;
  const round = a.round as number;
  if (a.type === "unlock") return { type: "unlock", round };
  if (a.type !== "draft" && a.type !== "lock") return null;
  const cells = unpackZone(a.cells);
  return cells && cells.length <= MAX_CELLS ? { type: a.type, round, cells: packZone(cells) } : null;
}
