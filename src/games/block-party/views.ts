/** What each student and the projector may see. A student is sent one pod at a time, and nobody's move before it's made. */
import type { Movement, PodMode, Tier } from "../../multiplayer/pods";
import type { Block, BoardMap, Move } from "./board";
import { chooses, deadlineOf, isPlaying, placesIn, type Pod, seatOf, type Trace } from "./pod";
import { champions, movementIn, type Phase, type Player, playerOf, podOf, ranking, type State } from "./state";

/** What stays the same all round. */
export interface PodInfo {
  id: number;
  level: number;
  name: string;
  tier: Tier | null;
  championship: boolean;
  map: BoardMap;
  cap: number;
  /** By slot. */
  seats: { player: string | null; name: string; bot?: true }[];
}
/** What changes from turn to turn. */
export interface PodNow {
  turn: number;
  endsAt: number | null;
  paused: boolean;
  over: boolean;
  seats: {
    at: Block | null;
    points: number;
    docks: number;
    /** Has a move planned. Never what, or how many. */
    ready: boolean;
    /** Has a move to make this turn. */
    choosing: boolean;
    away: boolean;
  }[];
}

export interface PodRow {
  player: string;
  name: string;
  points: number;
  docks: number;
  place: number;
}
export interface PodResult {
  id: number;
  name: string;
  tier: Tier | null;
  championship: boolean;
  rows: PodRow[];
}

/** Every pod in a line or two, for choosing one to watch. */
export interface PodChip {
  id: number;
  name: string;
  tier: Tier | null;
  turn: number;
  cap: number;
  over: boolean;
}

export interface Crowns {
  finals: string[];
  season: string[];
}

interface Shared {
  phase: Phase;
  level: number;
  levels: number;
  mode: PodMode;
  /** The last round, in a bracket with finals. */
  finals: boolean;
  calm: boolean;
}

export interface PlayerView extends Shared {
  me: { id: string; name: string; total: number; rank: number; of: number };
  /** Where they sit in `pod`, or null if they're only watching it. */
  slot: number | null;
  waits: number;
  /** What they mean to do next. Nobody else is sent it. */
  plan: Plan | null;
  /** Planned moves a bump threw away last turn. */
  dropped: number;
  pod: PodInfo | null;
  now: PodNow | null;
  last: Trace | null;
  pods: PodChip[];
  /** Up or down since the last round. */
  moved: Movement | null;
  /** How their own pod went in the round just played. */
  result: PodResult | null;
  /** Their pod's best turns, while they wait for the others to finish. */
  best: { pod: PodInfo; turns: Trace[] } | null;
  crowns: Crowns | null;
  top: { name: string; total: number; rank: number }[] | null;
}

export interface Plan {
  pod: number;
  slot: number;
  /** Sent back with every change to it. */
  run: number;
  moves: Move[];
}

export interface HostRow {
  id: string;
  name: string;
  seat: number;
  bot: boolean;
  away: boolean;
  total: number;
  rank: number;
  gained: number;
  /** Null for the bench. */
  pod: number | null;
  slot: number | null;
  moved: Movement | null;
  /** Their pod in the last round. */
  before: number | null;
}
export interface HostView extends Shared {
  pods: { info: PodInfo; now: PodNow; last: Trace | null; places: PodRow[] }[];
  board: HostRow[];
  results: PodResult[] | null;
  crowns: Crowns | null;
  /** Game time when the round, or the break, ends. */
  endsAt: number | null;
}

const nameOf = (s: State, id: string | null) => (id === null ? "Drone" : (playerOf(s, id)?.name ?? "?"));

export const infoOf = (s: State, p: Pod): PodInfo => ({
  id: p.id,
  level: p.level,
  name: p.name,
  tier: p.tier,
  championship: p.championship,
  map: p.map,
  cap: p.cap,
  seats: p.seats.map((x) => ({ player: x.player, name: nameOf(s, x.player), ...(x.bot && { bot: true as const }) })),
});

export const nowOf = (p: Pod): PodNow => ({
  turn: p.turn,
  endsAt: deadlineOf(p),
  paused: p.pausedAt !== null,
  over: p.over,
  seats: p.seats.map((x) => ({
    at: x.at,
    points: x.points,
    docks: x.docks.length,
    ready: x.plan.length > 0,
    choosing: isPlaying(p) && chooses(x),
    away: x.away,
  })),
});

const shared = (s: State): Shared => ({
  phase: s.phase,
  level: s.level,
  levels: s.settings.levels,
  mode: s.settings.mode,
  finals: s.settings.mode === "bracket" && s.settings.finals && s.level > 1 && s.level === s.settings.levels,
  calm: s.calm,
});

const resultsOf = (s: State): PodResult[] | null =>
  s.phase === "play"
    ? null
    : (s.history.at(-1)?.pods.map((p) => ({ ...p, rows: p.rows.map((r) => ({ ...r, name: nameOf(s, r.player) })) })) ??
      null);

const namesOf = (s: State, { finals, season }: Crowns): Crowns => ({
  finals: finals.map((id) => nameOf(s, id)),
  season: season.map((id) => nameOf(s, id)),
});
const crownsOf = (s: State) => (s.phase === "results" || s.phase === "over" ? namesOf(s, champions(s)) : null);

export function planOf(s: State, id: string): Plan | null {
  const pod = podOf(s, id);
  if (!pod || !isPlaying(pod) || s.phase !== "play") return null;
  const slot = seatOf(pod, id);
  const { plan: moves, run } = pod.seats[slot];
  return { pod: pod.id, slot, run, moves };
}

/** Whose board a student sees: their own, or while they have none, the one they picked or the first still going. */
function podShown(s: State, me: Player): Pod | null {
  const own = podOf(s, me.id);
  if (s.phase === "break") return own ?? null;
  if (s.phase !== "play") return null;
  if (own && !own.over) return own;
  const going = s.pods.filter((p) => !p.over);
  return s.pods.find((p) => p.id === me.watch) ?? going[0] ?? own ?? s.pods[0] ?? null;
}

export function viewForPlayer(s: State, id: string): PlayerView {
  const me = playerOf(s, id)!;
  const ranks = ranking(s);
  const mine = ranks.find((r) => r.player === me);
  const own = podOf(s, id);
  const pod = podShown(s, me);
  const slot = pod && pod === own ? seatOf(pod, id) : null;
  const ended = s.phase === "results" || s.phase === "over";
  return {
    ...shared(s),
    me: { id, name: me.name, total: mine?.total ?? me.total, rank: mine?.rank ?? ranks.length, of: ranks.length },
    slot,
    waits: slot === null ? 0 : pod!.seats[slot].waits,
    plan: planOf(s, id),
    dropped: slot === null ? 0 : pod!.seats[slot].dropped,
    pod: pod && infoOf(s, pod),
    now: pod && nowOf(pod),
    last: pod?.last ?? null,
    pods:
      s.phase === "play"
        ? s.pods.map(({ id, name, tier, turn, cap, over }) => ({ id, name, tier, turn, cap, over }))
        : [],
    moved: movementIn(s, id),
    result: resultsOf(s)?.find((p) => p.rows.some((r) => r.player === id)) ?? null,
    best: s.phase === "play" && own?.over && own.best.length > 0 && me.watch === null ? { pod: infoOf(s, own), turns: own.best } : null, // prettier-ignore
    crowns: crownsOf(s),
    top: ended ? ranks.slice(0, 5).map((r) => ({ name: r.player.name, total: r.total, rank: r.rank })) : null,
  };
}

export function viewForHost(s: State): HostView {
  const before = new Map(
    s.phase === "play" ? [] : s.history.at(-1)?.pods.flatMap((p) => p.rows.map((r) => [r.player, p.id] as const)),
  );
  return {
    ...shared(s),
    pods: s.pods.map((p) => ({
      info: infoOf(s, p),
      now: nowOf(p),
      last: p.last,
      places: placesIn(p).map((r) => ({ ...r, name: nameOf(s, r.player) })),
    })),
    board: ranking(s).map(({ player: p, total, rank, gained }) => {
      const pod = podOf(s, p.id);
      return {
        id: p.id,
        name: p.name,
        seat: p.seat,
        bot: !!p.bot,
        away: p.away,
        total,
        rank,
        gained,
        pod: pod?.id ?? null,
        slot: pod ? seatOf(pod, p.id) : null,
        moved: movementIn(s, p.id),
        before: before.get(p.id) ?? null,
      };
    }),
    results: resultsOf(s),
    crowns: crownsOf(s),
    endsAt: s.endsAt,
  };
}
