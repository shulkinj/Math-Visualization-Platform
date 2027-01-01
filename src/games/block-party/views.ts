/** What each student and the projector may see. A team's routes go only to that team, until the round is over. */
import type { Board } from "./board";
import type { Puzzle } from "./boards";
import type { Run } from "./run";
import { isAlone } from "./rules";
import { finishers, type Mode, mayPlan, type Phase, playerOf, pointsOf, type State, type Team, teamOf, totalOf } from "./state"; // prettier-ignore

interface Shared {
  mode: Mode;
  phase: Phase;
  round: number;
  rounds: number;
  calm: boolean;
  board: Board;
}

/** How a team stands, without giving away how they did it. */
export interface Standing {
  runs: number;
  bumps: number;
  /** Turns, once they've got everyone home. */
  turns: number | null;
  points: number;
  done: boolean;
}

export interface TeamView extends Standing {
  id: number;
  name: string;
  members: { id: string; name: string; away: boolean; idle: boolean; voted: boolean }[];
  /** For each block: who plans it, or null for anyone, and whether this student may. */
  blocks: { owner: string | null; mine: boolean }[];
  routes: string[];
  /** Someone has asked to run, so it'll start soon unless a route changes. */
  asked: boolean;
  /** The run on screen now. `runs` tells one from the next. */
  running: Run | null;
  last: Run | null;
}

/** What can be told once a round is over. */
export interface Outcome {
  best: number;
  /** Only once someone has asked to see it. */
  answer: string[] | null;
}

export interface PlayerView extends Shared {
  me: { id: string; name: string; total: number; rank: number; of: number };
  /** Null for someone who came after the round ended. */
  team: TeamView | null;
  /** Teams still at it. */
  waiting: number;
  /** Set once they've got everyone home, since they may want to try for it. */
  best: number | null;
  /** Their best run, once the round is over. */
  replay: Run | null;
  outcome: Outcome | null;
  /** They're the only one playing, so they say when to go on. */
  alone: boolean;
  top: { name: string; total: number; rank: number }[] | null;
}

export interface HostView extends Shared {
  endsAt: number | null;
  teams: (Standing & { id: number; name: string; members: string[]; running: boolean; waiting: boolean })[];
  /** Different runs that got everyone home, best first, for the end of the round. */
  replays: { id: number; name: string; points: number; run: Run }[];
  outcome: Outcome | null;
  top: { name: string; total: number; rank: number }[];
}

const boards = new WeakMap<Puzzle, Board>();
/** The puzzle without its secrets. The same object each time, so a screen knows nothing changed. */
function boardOf({ puzzle }: State): Board {
  const { id, rows, blocks, loops } = puzzle;
  if (!boards.has(puzzle)) boards.set(puzzle, { id, rows, blocks, loops });
  return boards.get(puzzle)!;
}

const shared = (s: State): Shared => ({
  mode: s.settings.mode,
  phase: s.phase,
  round: s.round,
  rounds: s.settings.rounds,
  calm: s.calm,
  board: boardOf(s),
});

const nameOf = (s: State, id: string) => playerOf(s, id)?.name ?? "?";
const teamName = (s: State, t: Team) => (s.settings.mode === "clockwork" ? nameOf(s, t.members[0]) : `Team ${t.id}`);
const standingOf = (t: Team): Standing => ({
  runs: t.runs,
  bumps: t.bumps,
  turns: t.finish?.turns ?? null,
  points: pointsOf(t),
  done: t.done,
});

/** Everyone still here, best first. Equal points share a rank. */
export function ranking(s: State) {
  const all = s.players.filter((p) => !p.gone).map((p) => ({ id: p.id, name: p.name, total: totalOf(s, p) }));
  return all
    .map((p) => ({ ...p, rank: 1 + all.filter((o) => o.total > p.total).length }))
    .sort((a, b) => a.rank - b.rank);
}

const finishRun = (s: State, t: Team): Run | null =>
  t.finish && { routes: t.finish.routes, turns: t.finish.turns, bumped: [], home: s.puzzle.blocks.map((_, i) => i), done: true }; // prettier-ignore
const outcomeOf = (s: State): Outcome | null =>
  s.phase === "show" || s.phase === "over"
    ? { best: s.puzzle.best, answer: s.answer ? [...s.puzzle.answer] : null }
    : null;
const topOf = (s: State, n: number) => ranking(s).slice(0, n).map(({ name, total, rank }) => ({ name, total, rank })); // prettier-ignore

const teamView = (s: State, t: Team, me: string): TeamView => ({
  ...standingOf(t),
  id: t.id,
  name: teamName(s, t),
  members: t.members.map((id) => {
    const { name = "?", away = false, idle = false } = playerOf(s, id) ?? {};
    return { id, name, away, idle, voted: t.votes.includes(id) };
  }),
  blocks: t.owners.map((owner, i) => ({ owner, mine: mayPlan(s, t, me, i) })),
  routes: t.routes,
  asked: t.goAt !== null,
  running: t.running?.run ?? null,
  last: t.last,
});

export function viewForPlayer(s: State, id: string): PlayerView {
  const ranks = ranking(s);
  const mine = ranks.find((r) => r.id === id);
  const team = teamOf(s, id);
  const outcome = outcomeOf(s);
  return {
    ...shared(s),
    me: { id, name: nameOf(s, id), total: mine?.total ?? 0, rank: mine?.rank ?? ranks.length, of: ranks.length },
    team: team ? teamView(s, team, id) : null,
    waiting: s.phase === "play" ? s.teams.filter((t) => t !== team && !t.done).length : 0,
    best: team?.finish ? s.puzzle.best : null,
    replay: outcome && team ? finishRun(s, team) : null,
    outcome,
    alone: isAlone(s),
    top: s.phase === "over" ? topOf(s, 5) : null,
  };
}

/** As many as the 3D stage can show at once. */
const REPLAYS = 4;

export function viewForHost(s: State): HostView {
  const outcome = outcomeOf(s);
  const seen = new Set<string>();
  const different = finishers(s).filter((t) => !seen.has(t.finish!.routes.join()) && seen.add(t.finish!.routes.join()));
  return {
    ...shared(s),
    endsAt: s.endsAt,
    teams: s.teams.map((t) => ({
      ...standingOf(t),
      id: t.id,
      name: teamName(s, t),
      members: t.members.map((id) => nameOf(s, id)),
      running: !!t.running,
      waiting: t.goAt !== null,
    })),
    replays: outcome
      ? different.slice(0, REPLAYS).map((t) => ({ id: t.id, name: teamName(s, t), points: t.finish!.points, run: finishRun(s, t)! })) // prettier-ignore
      : [],
    outcome,
    top: topOf(s, 10),
  };
}

/** What other teams mustn't see yet: the routes on this team's board, and those it has run. */
export function secretOf(s: State, id: string) {
  const team = s.phase === "play" ? teamOf(s, id) : undefined;
  const all = [team?.routes, team?.running?.run.routes, team?.last?.routes];
  // Two teams often start the same way, and that gives nothing away.
  return all.flatMap((routes) => (routes?.some((r) => r.length > 2) ? [{ routes }] : []));
}
