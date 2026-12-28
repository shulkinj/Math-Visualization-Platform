/**
 * Who sees what. Zones, wild cells and scores are public. Placements are secret until the run:
 * - while placing, a player gets only their own cells, and a teammate's once those are locked in. The projector gets
 *   only how many are in;
 * - from the run on, everyone gets every placement, and works out the generations themselves.
 */
import { awardsFor, type AwardRow } from "./awards";
import { asksReady } from "./rules";
import { groupScores, inRound, isLocked, playerOf, present, type Phase, type State } from "./state";

/**
 * A placement with its seat, such as "3:AAAEBgAAAAA". The seat keeps two players who choose the same cells apart, so
 * the tests can tell whose placement is in a message.
 */
export const packPlacement = (seat: number, cells: string) => `${seat}:${cells}`;
export function readPlacement(text: string): { seat: number; cells: string } {
  const [seat, cells] = text.split(":");
  return { seat: Number(seat), cells };
}

/** One for each seat, in order. */
export type RosterRow = [name: string, group: number, score: number];
/** One for each group, in order. The name is there for teams only. */
export type GroupRow = [score: number, team?: string];

export interface Common {
  phase: Phase;
  round: number;
  rounds: number;
  generations: number;
  /** The most cells each player may place. */
  cells: number;
  cols: number;
  rows: number;
  /** The seat at each place in the grid, or -1. */
  places: number[];
  /** Packed. */
  wild: string;
  roster: RosterRow[];
  groups: GroupRow[];
  /** Players who are done with this phase, out of how many. */
  done: [number, number];
  /** What was planted at each place, once it's out. */
  planted?: string[];
  /** At the end. */
  awards?: AwardRow[];
}

export interface PlayerView extends Common {
  seat: number;
  group: number;
  /** False for someone who arrived during this round. */
  playing: boolean;
  /** They're done looking at this phase. Null when it isn't up to the players. */
  ready: boolean | null;
  /** See `packPlacement`. Null for nothing yet. */
  mine: string | null;
  locked: boolean;
  /** Teammates' placements, once they're locked in. */
  mates: string[];
  /** Test runs each round, or null for no limit. */
  tests: number | null;
}

export interface HostView extends Common {
  /** Arrived during this round. */
  nextRound: string[];
}

function common(s: State): Common {
  const asks = asksReady(s);
  const active = (asks ? present(s) : inRound(s)).filter((p) => p.here);
  const done = active.filter((p) => (asks ? s.ready.includes(p.id) : isLocked(s, p.id)));
  const scores = groupScores(s);
  const out = s.phase === "run" || s.phase === "review" || s.phase === "final";
  return {
    phase: s.phase,
    round: s.round,
    rounds: s.settings.rounds,
    generations: s.settings.generations,
    cells: s.settings.cells,
    cols: s.cols,
    rows: s.rows,
    places: s.places,
    wild: s.wild,
    roster: s.players.map((p) => [p.name, p.group, p.score]),
    groups: s.groups.map((g, i): GroupRow => (g.team === undefined ? [scores[i]] : [scores[i], g.team])),
    done: [done.length, active.length],
    ...(out && s.last && { planted: s.last.planted }),
    ...((s.phase === "final" || s.phase === "over") && { awards: awardsFor(s) }),
  };
}

export function viewForPlayer(s: State, id: string): PlayerView {
  const p = playerOf(s, id)!;
  const mine = s.placed[id];
  return {
    ...common(s),
    seat: p.seat,
    group: p.group,
    playing: s.places.includes(p.seat),
    ready: asksReady(s) ? s.ready.includes(id) : null,
    mine: mine ? packPlacement(p.seat, mine.cells) : null,
    locked: !!mine?.locked,
    mates:
      s.phase === "place"
        ? inRound(s).flatMap((m) =>
            m !== p && m.group === p.group && isLocked(s, m.id) ? [packPlacement(m.seat, s.placed[m.id].cells)] : [],
          )
        : [],
    tests: s.settings.tests,
  };
}

export const viewForHost = (s: State): HostView => ({
  ...common(s),
  nextRound: present(s).flatMap((p) => (s.places.includes(p.seat) ? [] : [p.name])),
});
