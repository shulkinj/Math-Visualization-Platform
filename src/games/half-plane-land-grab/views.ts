/**
 * Who sees what. The map, who owns it, everyone's reach, and the zone are public. Claims are secret until the show:
 * - while planning, a player gets their own claim, and a teammate's once it's locked in. The projector gets only
 *   how many are in;
 * - in the show, everyone gets every claim, and works out from them what happened.
 * Maps and claims are packed into short strings, so a full view fits in one message.
 */
import { analyzeRound, awardsOf, questionsFor, type Award, type Highlight } from "./debrief";
import { packClaim, packOwners, packPlanes, packValues, scoresOf, type ZoneEvent } from "./map";
import type { MechanicId } from "./schedule";
import { inRound, isLocked, planOf, playerOf, present, type Phase, type State } from "./state";

/** One for each seat, in order. */
export type RosterRow = [name: string, group: number, x: number | null, y: number | null, bot: 0 | 1];
/** One for each group, in order. The name is there for teams only. */
export type GroupRow = [score: number, gain: number, reach: number, team?: string];

export interface Common {
  phase: Phase;
  round: number;
  rounds: number;
  calm: boolean;
  half: number;
  slopes: "basic" | "full";
  dashed: boolean;
  wedge: boolean;
  zones: boolean;
  intro?: { id: MechanicId; n: number; of: number };
  zone?: { kind: ZoneEvent["kind"]; planes: string };
  /** Leave the zone's shading off the map while planning, so students read the inequality. */
  zoneText: boolean;
  owners: string;
  values: string;
  roster: RosterRow[];
  groups: GroupRow[];
  /** Players who have locked in, out of how many. */
  done: [number, number];
  limitMs: number;
  /** Show how many rivals can reach each point. */
  heat: boolean;
  /** How big a claim was last round, on average. */
  typical: number | null;
  /** Everyone's claims, once they're out. */
  claims?: string[];
  /** The game stopped early because the map filled up. */
  full?: true;
  awards?: { players: Award[]; teams: Award[] };
}

export interface PlayerView extends Common {
  seat: number;
  group: number;
  /** False for someone who arrived during this round. */
  playing: boolean;
  mine: string | null;
  locked: boolean;
  /** Teammates' claims, once they're locked in. */
  mates: string[];
}

export interface HostView extends Common {
  /** Arrived during this round. */
  nextRound: string[];
  highlights?: Highlight[];
  questions?: string[];
}

function common(s: State): Common {
  const plan = planOf(s);
  const active = inRound(s).filter((p) => p.here);
  const scores = scoresOf(s, s.groups.length);
  const shown = s.phase === "resolve" || s.phase === "review";
  return {
    phase: s.phase,
    round: s.round,
    rounds: s.settings.rounds,
    calm: s.calm,
    half: s.half,
    slopes: plan.slopes,
    dashed: plan.dashed,
    wedge: plan.wedge,
    zones: !!plan.zones,
    ...(s.phase === "intro" && { intro: { id: plan.intros[s.beat], n: s.beat + 1, of: plan.intros.length } }),
    ...(s.zone && { zone: { kind: s.zone.kind, planes: packPlanes(s.zone.planes) } }),
    zoneText: s.settings.zoneText,
    owners: packOwners(s.owner),
    values: packValues(s.value),
    roster: s.players.map((p) => [p.name, p.group, p.hq?.[0] ?? null, p.hq?.[1] ?? null, p.bot ? 1 : 0]),
    groups: s.groups.map((g, i) => [scores[i], g.gain, g.reach, ...(g.team === undefined ? [] : [g.team])] as GroupRow), // prettier-ignore
    done: [active.filter((p) => isLocked(s, p.id)).length, active.length],
    limitMs: s.settings.claimMs,
    heat: s.settings.heat,
    typical: s.typical,
    ...(shown && s.last && { claims: s.last.claims.map((c) => packClaim(c.seat, c)) }),
    ...(s.full && { full: true }),
    ...((s.phase === "final" || s.phase === "over") && { awards: awardsOf(s) }),
  };
}

export function viewForPlayer(s: State, id: string): PlayerView {
  const p = playerOf(s, id)!;
  const mine = s.claims[id];
  const planning = s.phase === "plan";
  return {
    ...common(s),
    seat: p.seat,
    group: p.group,
    playing: inRound(s).includes(p),
    mine: mine && planning ? packClaim(p.seat, mine) : null,
    locked: planning && !!mine?.locked,
    mates: planning
      ? inRound(s).flatMap((m) =>
          m.group === p.group && m !== p && isLocked(s, m.id) ? [packClaim(m.seat, s.claims[m.id])] : [],
        )
      : [],
  };
}

export function viewForHost(s: State): HostView {
  return {
    ...common(s),
    nextRound: present(s).flatMap((p) => (inRound(s).includes(p) ? [] : [p.name])),
    ...(s.phase === "review" && { highlights: analyzeRound(s), questions: questionsFor(s) }),
  };
}
