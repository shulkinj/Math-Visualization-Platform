/** Rounds, teams and runs. What happens inside a run is in run.ts. */
import { shuffle, streamFor } from "../../core/math";
import type { GameContext, GameEvent, GamePlayer, GameStep } from "../../multiplayer/game";
import { mixTeams } from "../../multiplayer/pods";
import { TRANSFORMS, transformBoard, transformRoute } from "./board";
import { type Blocks, type Difficulty, DIFFICULTIES, LIBRARY, type Puzzle } from "./boards";
import { isRoute, play, ROUTE_MAX, type Run } from "./run";
import { mayPlan, type Player, playerOf, pointsFor, pointsOf, type Settings, type State, type Team, teamOf } from "./state"; // prettier-ignore

/** `round` says which round it was meant for, so one that arrives late is ignored. */
export type Action =
  | { type: "route"; round: number; block: number; route: string }
  /** Ask to run, or take it back. */
  | { type: "run"; round: number; on: boolean }
  /** Happy with the score, or want another go after all. */
  | { type: "done"; round: number; on: boolean }
  /** For someone playing alone: the next board, or the answer to this one. */
  | { type: "next"; round: number }
  | { type: "answer"; round: number };

/** What the teacher can do on the game's own screen. */
export type Choice = { do: "calm" | "answer"; on: boolean } | { do: "endRound" | "next" };

export const MEET_MS = 20_000;
/** After this long with nothing from someone, their team can plan their block too. */
export const IDLE_MS = 60_000;
/** Once one person asks to run, the others have this long to agree or change a route. */
export const VOTE_MS = 10_000;
/** How long a run takes to watch. `show.ts` keeps to this. */
export const TURN_MS = 600;
export const LEAD_MS = 500;
export const TAIL_MS = 1500;
export const watchMs = (run: Run) => LEAD_MS + run.turns * TURN_MS + TAIL_MS;

// ---------- Setting up ----------

const newPlayer = ({ id, name }: GamePlayer, now: number): Player => ({
  id, name, total: 0, gone: false, away: false, acted: now, idle: false,
}); // prettier-ignore

/** One block for each player in a full team, and a pair takes two each. */
export const blocksFor = ({ mode, teamSize }: Pick<Settings, "mode" | "teamSize">): Blocks =>
  mode === "clockwork" ? 1 : teamSize === 3 ? 3 : 4;
const seatsIn = (s: Settings) => (s.mode === "clockwork" ? 1 : s.teamSize);

export const difficultyOf = (
  { difficulty, rounds }: Pick<Settings, "difficulty" | "rounds">,
  round: number,
): Difficulty =>
  difficulty !== "climb" ? difficulty : DIFFICULTIES[rounds === 1 ? 0 : Math.round(((round - 1) * 2) / (rounds - 1))];

/** Everyone gets the same board, turned or flipped by chance. None comes up twice in a game. */
export function puzzleFor(settings: Settings, round: number, seed: number): Puzzle {
  const level = difficultyOf(settings, round);
  const before = Array.from({ length: round - 1 }, (_, i) => difficultyOf(settings, i + 1)).filter((d) => d === level);
  const list = shuffle(streamFor(`boards:${level}`, seed), LIBRARY[blocksFor(settings)][level]);
  const board = list[before.length % list.length];
  const t = Math.floor(streamFor(`turn:${round}`, seed)() * TRANSFORMS);
  return { ...transformBoard(board, t), answer: board.answer.map((r) => transformRoute(r, t)) };
}

export function start(settings: Settings, players: GamePlayer[], { now, rng }: GameContext): State {
  const seed = Math.floor(rng() * 2 ** 32);
  return newRound(
    {
      settings,
      seed,
      calm: false,
      phase: "meet",
      endsAt: null,
      round: 0,
      players: players.map((p) => newPlayer(p, now)),
      puzzle: puzzleFor(settings, 1, seed),
      teams: [],
      answer: false,
      history: [],
    },
    now,
  );
}

function newTeam(id: number, members: string[], blocks: number): Team {
  const each = Math.floor(blocks / members.length);
  return {
    id,
    members,
    // What can't be shared out evenly belongs to the whole team.
    owners: Array.from({ length: blocks }, (_, i) => (i < each * members.length ? members[i % members.length] : null)),
    routes: Array<string>(blocks).fill(""),
    votes: [],
    goAt: null,
    running: null,
    last: null,
    runs: 0,
    bumps: 0,
    most: 0,
    finish: null,
    done: false,
  };
}

/** Last round's teams, with those who've left taken out and anyone new or on their own put in where there's room. */
function keepTeams(s: State, here: string[], size: number): string[][] {
  const teams = s.teams.map((t) => t.members.filter((id) => here.includes(id)));
  const settled = teams.filter((t) => t.length > 1 || size === 1);
  const loose = here.filter((id) => !settled.some((t) => t.includes(id)));
  const extra: string[][] = [];
  for (const id of loose) {
    const all = [...settled, ...extra].filter((t) => t.length > 0 && t.length < size);
    const room = all.sort((a, b) => a.length - b.length)[0];
    if (room) room.push(id);
    else extra.push([id]);
  }
  return [...settled.filter((t) => t.length), ...extra];
}

function newRound(s: State, now: number): State {
  const { settings } = s;
  const round = s.round + 1;
  const size = seatsIn(settings);
  const here = s.players.filter((p) => !p.gone).map((p) => p.id);
  const old = s.history.map((r) => ({ pods: r.teams.map((t) => t.members), bench: [] }));
  const groups =
    size === 1
      ? here.map((id) => [id])
      : settings.mix || round === 1
        ? mixTeams(here, size, old, s.seed)
        : keepTeams(s, here, size);
  const puzzle = puzzleFor(settings, round, s.seed);
  const next: State = {
    ...s,
    phase: "meet",
    round,
    puzzle,
    endsAt: now + MEET_MS,
    teams: groups.map((members, i) => newTeam(i + 1, members, puzzle.blocks.length)),
    answer: false,
  };
  // There's nobody to find if everyone's alone, or the teams are the same as before.
  const meets = groups.length > 1 && size > 1 && (settings.mix || round === 1);
  return meets ? next : begin(next, now);
}

const begin = (s: State, now: number): State => ({
  ...s,
  phase: "play",
  endsAt: s.settings.roundMs === null ? null : now + s.settings.roundMs,
  players: s.players.map((p) => ({ ...p, acted: now, idle: false })),
});

// ---------- Runs ----------

const withTeam = (s: State, team: Team, change: Partial<Team>): State => ({
  ...s,
  teams: s.teams.map((t) => (t === team ? { ...t, ...change } : t)),
});

const hasRoute = (t: Team) => t.routes.some((r) => r.length > 0);

/** Starts the run if everyone who's around has asked for it, or it's time. */
function maybeRun(s: State, t: Team, now: number): State {
  if (t.running || t.goAt === null || !hasRoute(t)) return s;
  const around = t.members.filter((id) => !playerOf(s, id)?.away && !playerOf(s, id)?.idle);
  if (now < t.goAt && !around.every((id) => t.votes.includes(id))) return s;
  const run = play(s.puzzle, t.routes);
  return withTeam(s, t, { votes: [], goAt: null, done: false, runs: t.runs + 1, running: { run, until: now + watchMs(run) } }); // prettier-ignore
}

/** Once a run has been seen, it counts. */
function seen(s: State, t: Team, now: number): Team {
  if (!t.running) return t;
  const { run } = t.running;
  const bumps = t.bumps + (run.bumped.length ? 1 : 0);
  const finish = { turns: run.turns, points: pointsFor(run.turns, s.puzzle.best, bumps), routes: run.routes, at: now };
  const better = run.done && (!t.finish || finish.points > t.finish.points || (finish.points === t.finish.points && finish.turns < t.finish.turns)); // prettier-ignore
  return {
    ...t,
    running: null,
    last: run,
    bumps,
    most: Math.max(t.most, run.home.length),
    finish: better ? finish : t.finish,
    // Nobody can do better than the fewest turns.
    done: run.done && run.turns === s.puzzle.best,
  };
}

const seeRuns = (s: State, now: number, all = false): State =>
  s.teams.some((t) => t.running && (all || now >= t.running.until))
    ? { ...s, teams: s.teams.map((t) => (t.running && (all || now >= t.running.until) ? seen(s, t, now) : t)) }
    : s;

function endRound(s: State, now: number): State {
  if (s.phase !== "play") return s;
  const { teams } = seeRuns(s, now, true);
  const won = new Map(teams.flatMap((t) => t.members.map((id) => [id, pointsOf(t)] as const)));
  return {
    ...s,
    phase: "show",
    endsAt: null,
    teams: teams.map((t) => ({ ...t, votes: [], goAt: null })),
    players: s.players.map((p) => ({ ...p, total: p.total + (won.get(p.id) ?? 0) })),
    history: [
      ...s.history,
      { puzzle: s.puzzle.id, teams: teams.map((t) => ({ members: t.members, points: pointsOf(t) })) },
    ],
  };
}

/** A team nobody is at doesn't keep the others waiting. */
const waitsFor = (s: State, t: Team) => !t.done && t.members.some((id) => !playerOf(s, id)?.away);
const settle = (s: State, now: number): State =>
  s.phase === "play" && s.teams.some((t) => t.done) && !s.teams.some((t) => t.running || waitsFor(s, t)) ? endRound(s, now) : s; // prettier-ignore

function next(s: State, now: number): State {
  if (s.phase !== "show") return s;
  const over = s.round >= s.settings.rounds || !s.players.some((p) => !p.gone);
  return over ? { ...s, phase: "over", endsAt: null } : newRound(s, now);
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
      return { state: settle(leave(s, e.playerId, e.gone), now) };
    case "host":
      return { state: host(s, e, now) };
  }
}

/** The only student in the game, who has nobody else to wait for. */
export const isAlone = (s: State) => s.players.filter((p) => !p.gone).length === 1;

function act(s: State, id: string, a: Action, now: number): State {
  const t = teamOf(s, id);
  if (!t || a.round !== s.round) return s;
  if (a.type === "next" || a.type === "answer") {
    if (s.phase !== "show" || !isAlone(s)) return s;
    return a.type === "next" ? next(s, now) : { ...s, answer: true };
  }
  if (s.phase !== "play") return s;
  const awake: State = {
    ...s,
    players: s.players.map((p) => (p.id === id ? { ...p, acted: now, idle: false } : p)),
  };
  if (t.running) return awake;
  if (a.type === "done") return t.finish && t.done !== a.on ? withTeam(awake, t, { done: a.on }) : awake;
  if (a.type === "route") {
    if (!mayPlan(s, t, id, a.block) || t.routes[a.block] === a.route || !isRoute(s.puzzle, a.block, a.route)) return awake; // prettier-ignore
    const routes = t.routes.map((r, i) => (i === a.block ? a.route : r));
    return withTeam(awake, t, { routes, votes: [], goAt: null, done: false });
  }
  const votes = t.votes.filter((v) => v !== id);
  if (!a.on) return withTeam(awake, t, { votes, goAt: votes.length ? t.goAt : null });
  if (!hasRoute(t)) return awake;
  const asked = withTeam(awake, t, { votes: [...votes, id], goAt: t.goAt ?? now + VOTE_MS });
  return maybeRun(asked, teamOf(asked, id)!, now);
}

function tick(s: State, now: number): State {
  if (s.phase === "meet") return now >= s.endsAt! ? begin(s, now) : s;
  if (s.phase !== "play") return s;
  let out = seeRuns(s, now);
  if (s.endsAt !== null && now >= s.endsAt) return endRound(out, now);
  if (out.players.some((p) => !p.idle && now >= p.acted + IDLE_MS))
    out = { ...out, players: out.players.map((p) => (now >= p.acted + IDLE_MS ? { ...p, idle: true } : p)) };
  for (const { id } of out.teams)
    out = maybeRun(
      out,
      out.teams.find((t) => t.id === id)!,
      now,
    );
  return settle(out, now);
}

function join(s: State, player: GamePlayer, now: number): State {
  const known = playerOf(s, player.id);
  if (known && !known.gone)
    return known.away ? { ...s, players: s.players.map((p) => (p === known ? { ...p, away: false, idle: false, acted: now } : p)) } : s; // prettier-ignore
  const players = known
    ? s.players.map((p) => (p === known ? { ...p, gone: false, away: false, idle: false, acted: now } : p))
    : [...s.players, newPlayer(player, now)];
  const out = { ...s, players };
  // Once a round is over, they start with the next one.
  if (s.phase === "show") return out;
  const room = s.teams
    .filter((t) => t.members.length < seatsIn(s.settings) && !t.running)
    .sort((a, b) => a.members.length - b.members.length)[0];
  if (!room) {
    const id = 1 + Math.max(0, ...s.teams.map((t) => t.id));
    return { ...out, teams: [...s.teams, newTeam(id, [player.id], s.puzzle.blocks.length)] };
  }
  // They take a block nobody has, or one from whoever has the most.
  const count = (o: string | null) => room.owners.filter((x) => x === o).length;
  const free = room.owners.indexOf(null);
  const busiest = [...room.members].sort((a, b) => count(b) - count(a))[0];
  const block = free >= 0 ? free : count(busiest) > 1 ? room.owners.lastIndexOf(busiest) : -1;
  const owners = room.owners.map((o, i) => (i === block ? player.id : o));
  return withTeam(out, room, { members: [...room.members, player.id], owners, done: false });
}

function leave(s: State, id: string, gone: boolean): State {
  const known = playerOf(s, id);
  if (!known || known.gone || (known.away && !gone)) return s;
  const out = { ...s, players: s.players.map((p) => (p === known ? { ...p, away: true, gone } : p)) };
  const t = teamOf(s, id);
  if (!t || !gone || s.phase === "show") return out;
  const members = t.members.filter((m) => m !== id);
  if (!members.length) return { ...out, teams: s.teams.filter((x) => x !== t) };
  const owners = t.owners.map((o) => (o === id ? null : o));
  return withTeam(out, t, { members, owners, votes: t.votes.filter((v) => v !== id) });
}

function host(s: State, e: GameEvent<Action> & { type: "host" }, now: number): State {
  if (e.command === "end") return { ...endRound(s, now), phase: "over", endsAt: null };
  if (e.command === "skip") {
    if (s.phase === "meet") return begin(s, now);
    if (s.phase === "show") return next(s, now);
    // Runs on screen are seen first, so nobody loses one.
    return s.teams.some((t) => t.running) ? settle(seeRuns(s, now, true), now) : endRound(s, now);
  }
  const c = e.command === "choose" ? parseChoice(e.choice) : null;
  if (!c) return s;
  if (c.do === "calm") return s.calm === c.on ? s : { ...s, calm: c.on };
  if (c.do === "answer") return s.phase !== "show" || s.answer === c.on ? s : { ...s, answer: c.on };
  return c.do === "next" ? next(s, now) : endRound(s, now);
}

// ---------- Messages ----------

const isCount = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < 1000;

export function parseAction(raw: unknown): Action | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { type, round, block, route, on } = raw as Record<string, unknown>;
  if (!isCount(round)) return null;
  if (type === "route")
    return isCount(block) && typeof route === "string" && route.length <= ROUTE_MAX && /^[nesw-]*$/.test(route)
      ? { type, round, block, route }
      : null;
  if (type === "run" || type === "done") return typeof on === "boolean" ? { type, round, on } : null;
  return type === "next" || type === "answer" ? { type, round } : null;
}

export function parseChoice(raw: unknown): Choice | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { do: what, on } = raw as Record<string, unknown>;
  if (what === "endRound" || what === "next") return { do: what };
  return (what === "calm" || what === "answer") && typeof on === "boolean" ? { do: what, on } : null;
}
