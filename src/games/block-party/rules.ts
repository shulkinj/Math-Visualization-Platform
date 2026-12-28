/** The season: rounds of independent pods, with a break between them. The game inside a pod is in pod.ts. */
import { hashString, pick, shuffle, streamFor } from "../../core/math";
import type { GameContext, GameEvent, GamePlayer, GameStep } from "../../multiplayer/game";
import { planPods, seatsOf } from "../../multiplayer/pods";
import { type BoardMap, DIRECTIONS, type Move, TRANSFORMS, transformMap } from "./board";
import { chooseMove, type Skill, skillOf, thinkMs } from "./bots";
import { mapsFor } from "./maps";
import { chooses, isPlaying, makePod, placesIn, type Pod, type PodEvent, reducePod } from "./pod";
import { MAX_POD, type Player, playerOf, podOf, roundsOf, type Settings, type State } from "./state";

/** Every change to a plan names the pod and which plan it was, so one that arrives late is ignored. */
interface Plan {
  pod: number;
  level: number;
  run: number;
}
export type Action =
  | ({ type: "add"; move: Move } & Plan)
  | ({ type: "undo" | "clear" } & Plan)
  /** Look at another pod, for someone with no game of their own right now. */
  | { type: "watch"; pod: number };

/** What the teacher can do on the game's own screen. */
export type Choice =
  | { do: "calm"; on: boolean }
  | { do: "pause" | "resume" | "resolve"; pod: number }
  | { do: "endRound" }
  /** Between rounds. Pod 0 is the bench. A full pod sends `swap` back the other way. */
  | { do: "move"; player: string; to: number; swap?: string };

export const BREAK_MS = 12_000;
/** Bots start thinking once most of the last turn has been seen. */
const WATCH_MS = 700;
const RESULTS_MS = 20_000;
const BOT_NAMES = "Ada Blaise Carl Dot Emmy Fibo Gauss Hypatia Isaac Jade Kepler Lovelace".split(" ");
export const MAX_BOTS = BOT_NAMES.length;

// ---------- Setting up ----------

const newPlayer = ({ id, name }: GamePlayer, seat: number, since: number): Player => ({
  id, name, seat, total: 0, gone: false, away: false, since, watch: null,
}); // prettier-ignore

export interface Setup {
  settings: Settings;
  players: GamePlayer[];
  bots: number;
  /** Null for a mix. */
  skill: Skill | null;
}

export function start({ settings, players, bots, skill }: Setup, { now, rng }: GameContext): State {
  const seed = Math.floor(rng() * 2 ** 32);
  const people = players.map((p, i) => newPlayer(p, i, 1));
  // Someone on their own gets company.
  const count = players.length === 1 ? Math.max(1, bots) : bots;
  const robots = Array.from({ length: count }, (_, i) => ({
    ...newPlayer({ id: `bot-${i + 1}`, name: `Bot ${BOT_NAMES[i]}` }, people.length + i, 1),
    bot: skill ?? skillOf(i, seed),
  }));
  const s: State = {
    settings,
    seed,
    calm: false,
    phase: "break",
    endsAt: null,
    level: 1,
    players: [...people, ...robots],
    pods: [],
    history: [],
  };
  return planLevel(s, 1, now);
}

/** Two seats, or four. */
export const slotsFor = (players: number) => (players <= 2 ? 2 : 4);

/** The map for a pod: a different one in each pod and each round while they last, turned or flipped by chance. */
function mapFor(s: State, level: number, podId: number, slots: 2 | 4): BoardMap {
  const maps = shuffle(streamFor(`maps:${slots}`, s.seed), mapsFor(slots));
  const map = maps[((level - 1) * MAX_POD + podId - 1) % maps.length];
  return transformMap(map, pick(streamFor(`turn:${level}:${podId}`, s.seed), Array.from({ length: TRANSFORMS }, (_, i) => i))); // prettier-ignore
}

function podFor(s: State, level: number, plan: Pick<Pod, "id" | "name" | "tier" | "championship">, ids: string[]): Pod {
  const slots = slotsFor(ids.length);
  return makePod({
    id: plan.id,
    name: plan.name,
    tier: plan.tier,
    championship: plan.championship,
    level,
    seed: hashString(`${s.seed}:${level}:${plan.id}`),
    map: mapFor(s, level, plan.id, slots),
    turnMs: s.settings.turnMs,
    seats: seatsOf(ids, slots, level).map((id) => {
      const p = id === null ? undefined : playerOf(s, id);
      return { player: id, ...(p?.bot && { bot: p.bot }), away: p?.away ?? false };
    }),
  });
}

function planLevel(s: State, level: number, now: number): State {
  const { settings, history } = s;
  const last = new Map(history.at(-1)?.pods.flatMap((p) => p.rows.map((r) => [r.player, r.place] as const)));
  const here = s.players.filter((p) => !p.gone);
  const plan = planPods({
    players: here.map((p) => p.id),
    podCount: settings.podCount,
    preferredPodSize: settings.preferredPodSize,
    maxPodSize: MAX_POD,
    mode: settings.mode,
    level,
    standings: here.map((p) => ({ id: p.id, points: p.total, lastPlace: last.get(p.id) })),
    history: roundsOf(s),
    seed: s.seed,
    finals: settings.finals && level === settings.levels,
  });
  return {
    ...s,
    phase: "break",
    level,
    endsAt: now + BREAK_MS,
    players: s.players.map((p) => ({ ...p, watch: null })),
    pods: plan.pods.map((p) => podFor(s, level, p, p.players)),
  };
}

// ---------- Rounds ----------

const eachPod = (s: State, e: PodEvent, now: number, only?: number): State => {
  const pods = s.pods.map((p) => (only === undefined || p.id === only ? reducePod(p, e, now) : p));
  return pods.some((p, i) => p !== s.pods[i]) ? { ...s, pods } : s;
};

const startLevel = (s: State, now: number): State =>
  eachPod({ ...s, phase: "play", endsAt: now + s.settings.roundMs }, { type: "start" }, now);

/** Adds the round's points and goes on, once every pod is done. */
function finishLevel(s: State, now: number): State {
  const pods = s.pods.map((p) => ({ id: p.id, name: p.name, tier: p.tier, championship: p.championship, rows: placesIn(p) })); // prettier-ignore
  const won = new Map(pods.flatMap((p) => p.rows.map((r) => [r.player, r.points] as const)));
  const next: State = {
    ...s,
    players: s.players.map((p) => ({ ...p, total: p.total + (won.get(p.id) ?? 0) })),
    history: [
      ...s.history,
      { level: s.level, pods, bench: s.players.filter((p) => !p.gone && !won.has(p.id)).map((p) => p.id) },
    ],
  };
  const done = s.level >= s.settings.levels || !s.players.some((p) => !p.gone);
  return done ? { ...next, phase: "results", endsAt: now + RESULTS_MS } : planLevel(next, s.level + 1, now);
}

const settle = (s: State, now: number): State =>
  s.phase === "play" && s.pods.every((p) => p.over) ? finishLevel(s, now) : s;

const endLevel = (s: State, now: number): State => (s.phase === "play" ? settle(eachPod(s, { type: "end" }, now), now) : s); // prettier-ignore

// ---------- Practice bots ----------

/** One pod's bots choose a move once they've thought for a while. When and what depends only on the pod and the turn. */
export function runBots(pod: Pod, now: number, hurry = false): Pod {
  if (!isPlaying(pod) || pod.pausedAt !== null || !pod.seats.some((s) => s.bot)) return pod;
  const { turn } = pod;
  const people = pod.seats.filter((s) => chooses(s) && !s.bot && !s.away);
  const alone = people.length > 0 && people.every((s) => s.plan.length);
  let out = pod;
  for (const [slot, s] of pod.seats.entries()) {
    if (!s.bot || !chooses(s) || s.plan.length) continue;
    const rng = streamFor(`bot:${turn}:${slot}`, pod.seed);
    const think = thinkMs(s.bot, rng);
    const move = chooseMove({ map: pod.map, blocks: pod.seats.map((x) => x.at), last: pod.last }, slot, s.bot, rng);
    const wait = hurry ? 0 : WATCH_MS + (alone ? think / 3 : think);
    if (!move || now < pod.since + wait) continue;
    out = reducePod(out, { type: "add", player: s.player!, run: s.run, move }, now);
    if (out.turn !== turn || out.over) break;
  }
  return out;
}

// ---------- Events ----------

export function reduce(s: State, e: GameEvent<Action>, { now }: GameContext): GameStep<State> {
  if (s.phase === "over") return { state: s };
  switch (e.type) {
    case "action":
      return { state: settle(act(s, e.playerId, e.action, now), now) };
    case "tick":
      return { state: tick(s, now) };
    case "join":
      return { state: join(s, e.player, now) };
    case "leave":
      return { state: leave(s, e.playerId, e.gone, now) };
    case "host":
      return { state: host(s, e, now) };
  }
}

function act(s: State, id: string, a: Action, now: number): State {
  const mine = podOf(s, id);
  if (a.type === "watch") {
    const p = playerOf(s, id);
    if (!p || p.watch === a.pod || s.phase !== "play" || (mine && !mine.over) || !s.pods.some((x) => x.id === a.pod))
      return s;
    return { ...s, players: s.players.map((x) => (x === p ? { ...x, watch: a.pod } : x)) };
  }
  if (s.phase !== "play" || a.level !== s.level || mine?.id !== a.pod) return s;
  return eachPod(s, { ...a, player: id }, now, a.pod);
}

function tick(s: State, now: number): State {
  if (s.phase === "break") return now >= s.endsAt! ? startLevel(s, now) : s;
  if (s.phase === "results") return now >= s.endsAt! ? { ...s, phase: "over", endsAt: null } : s;
  let next = now >= s.endsAt! ? eachPod(s, { type: "close" }, now) : s;
  // Once every student is done, bots with a pod to themselves don't keep them waiting.
  const people = next.pods.filter((p) => p.seats.some((x) => x.player !== null && !x.bot));
  const hurry = people.every((p) => p.over);
  const pods = next.pods.map((p) => reducePod(runBots(p, now, hurry), { type: hurry ? "resolve" : "tick" }, now));
  if (pods.some((p, i) => p !== next.pods[i])) next = { ...next, pods };
  return settle(next, now);
}

function join(s: State, player: GamePlayer, now: number): State {
  const known = playerOf(s, player.id);
  if (known) {
    if (!known.gone && !known.away) return s;
    const back = { ...s, players: s.players.map((p) => (p === known ? { ...p, gone: false, away: false } : p)) };
    return eachPod(back, { type: "away", player: player.id, away: false }, now);
  }
  const fresh = newPlayer(player, s.players.length, s.phase === "break" ? s.level : s.level + 1);
  const next = { ...s, players: [...s.players, fresh] };
  // During a break there may still be a drone to replace. Otherwise they play from the next round.
  const room = s.phase === "break" ? smallest(s.pods.filter((p) => idsIn(p).length < MAX_POD)) : undefined;
  return room ? replace(next, room, [...idsIn(room), player.id]) : next;
}

function leave(s: State, id: string, gone: boolean, now: number): State {
  const known = playerOf(s, id);
  if (!known || (known.away && known.gone === gone)) return s;
  let next: State = { ...s, players: s.players.map((p) => (p === known ? { ...p, away: true, gone } : p)) };
  const pod = podOf(s, id);
  if (!pod) return next;
  if (gone && s.phase === "break" && idsIn(pod).length > 1) return replace(next, pod, idsIn(pod).filter((x) => x !== id)); // prettier-ignore
  next = eachPod(next, { type: "away", player: id, away: true }, now);
  // Nobody is left to play it.
  const empty = !pod.seats.some((x) => x.player !== null && !playerOf(next, x.player)?.gone);
  return gone && empty ? settle(eachPod(next, { type: "end" }, now, pod.id), now) : next;
}

function host(s: State, e: GameEvent<Action> & { type: "host" }, now: number): State {
  if (e.command === "end") {
    const ended = endLevel(s, now);
    return { ...ended, phase: "over", endsAt: null };
  }
  if (e.command === "skip") {
    if (s.phase === "break") return startLevel(s, now);
    if (s.phase === "results") return { ...s, phase: "over", endsAt: null };
    return settle(eachPod(s, { type: "resolve" }, now), now);
  }
  if (e.command !== "choose") return s;
  const c = parseChoice(e.choice);
  if (!c) return s;
  if (c.do === "calm") return s.calm === c.on ? s : { ...s, calm: c.on };
  if (c.do === "endRound") return endLevel(s, now);
  if (c.do === "move") return s.phase === "break" ? movePlayer(s, c.player, c.to, c.swap) : s;
  return s.phase === "play" ? settle(eachPod(s, { type: c.do }, now, c.pod), now) : s;
}

// ---------- Moving players between rounds ----------

/** A pod's players in the order they joined. */
const idsIn = (p: Pod) => p.seats.flatMap((x) => x.player ?? []);
const smallest = (pods: Pod[]) => pods.reduce<Pod | undefined>((a, b) => (a && idsIn(a).length <= idsIn(b).length ? a : b), undefined); // prettier-ignore

/** The same pod with other players. It may need the other size of map. */
function replace(s: State, pod: Pod, ids: string[]): State {
  const inOrder = s.players.filter((p) => ids.includes(p.id)).map((p) => p.id);
  return { ...s, pods: s.pods.map((p) => (p === pod ? podFor(s, s.level, p, inOrder) : p)) };
}

function movePlayer(s: State, id: string, to: number, swap?: string): State {
  const player = playerOf(s, id);
  const from = podOf(s, id);
  const target = s.pods.find((p) => p.id === to);
  if (!player || player.gone || (to !== 0 && !target) || from === target) return s;
  if (swap !== undefined && (playerOf(s, swap)?.gone !== false || podOf(s, swap) !== target)) return s;
  if (target && swap === undefined && idsIn(target).length >= MAX_POD) return s;
  // A pod can't be left empty.
  if (from && swap === undefined && idsIn(from).length === 1) return s;
  let next = s;
  if (from) next = replace(next, from, [...idsIn(from).filter((x) => x !== id), ...(swap ? [swap] : [])]);
  if (target) next = replace(next, target, [...idsIn(target).filter((x) => x !== swap), id]);
  return next;
}

// ---------- Messages ----------

const isMove = (m: unknown): m is Move => m === "wait" || (DIRECTIONS as readonly unknown[]).includes(m);
const isCount = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < 1000;

export function parseAction(raw: unknown): Action | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { type, pod, level, run, move } = raw as Record<string, unknown>;
  if (!isCount(pod)) return null;
  if (type === "watch") return { type, pod };
  if (!isCount(level) || !isCount(run)) return null;
  if (type === "add" && isMove(move)) return { type, pod, level, run, move };
  if (type === "undo" || type === "clear") return { type, pod, level, run };
  return null;
}

export function parseChoice(raw: unknown): Choice | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { do: what, on, pod, player, to, swap } = raw as Record<string, unknown>;
  if (what === "endRound") return { do: what };
  if (what === "calm" && typeof on === "boolean") return { do: what, on };
  if ((what === "pause" || what === "resume" || what === "resolve") && isCount(pod)) return { do: what, pod };
  if (what === "move" && typeof player === "string" && isCount(to) && (swap === undefined || typeof swap === "string"))
    return { do: what, player, to, ...(swap !== undefined && { swap }) };
  return null;
}

/** Points by player, without the game's own bots. */
export const scoresOf = (s: State, total: (p: Player) => number): Record<string, number> =>
  Object.fromEntries(s.players.filter((p) => !p.bot).map((p) => [p.id, total(p)]));
