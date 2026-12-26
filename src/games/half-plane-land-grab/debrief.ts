/** What was interesting about a round, and who gets which award. Only from claims everyone has already seen. */
import {
  isParallel,
  isPerpendicular,
  onBoundary,
  satisfiesAll,
  toInequalityTex,
  toSystemText,
  toSystemTex,
  type HalfPlane,
} from "../../core/math";
import { discOf, FREE, indexOf, isFlooded, onMap, pointAt, reduced, type Land, type Point } from "./map";
import { resolveRound, type PlayedClaim, type Resolution } from "./resolve";
import { hasTeams, present, type Played, type State } from "./state";

export type HighlightKind = "contest" | "boundary" | "parallel" | "perpendicular" | "flood" | "boom" | "tie";

export interface Highlight {
  kind: HighlightKind;
  /** Plain words, with TeX between dollar signs. */
  text: string;
  /** Who it's about. */
  seats: number[];
  /** Where to look on the map. */
  at?: Point;
  /** To put on the screen while the class talks about this. */
  question: string;
}

const pointText = ([x, y]: Point) => `(${x}, ${y})`.replaceAll("-", "−");
const count = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : "s"}`;
const middle = (half: number, cells: readonly number[]): Point => pointAt(half, cells[Math.floor(cells.length / 2)]);

const landOf = (half: number, p: Played): Land => ({ half, ...p.land });

/** Every pair of fences from different groups that are near enough to matter. */
function pairs(claims: readonly PlayedClaim[]) {
  const out: { a: PlayedClaim; b: PlayedClaim; ha: HalfPlane; hb: HalfPlane; gap: number }[] = [];
  claims.forEach((a, i) =>
    claims.slice(i + 1).forEach((b) => {
      if (a.group === b.group) return;
      const gap = Math.max(Math.abs(a.anchor[0] - b.anchor[0]), Math.abs(a.anchor[1] - b.anchor[1]));
      if (gap > a.reach + b.reach) return;
      for (const ha of a.planes) for (const hb of b.planes) out.push({ a, b, ha, hb, gap });
    }),
  );
  return out.sort((x, y) => x.gap - y.gap);
}

export interface BoundaryCall {
  claim: number;
  /** A point on the fence whose fate the boundary decided, for the claimant. */
  at: Point;
  was: HalfPlane["boundary"];
  /** Points of value its group won, and would have won with the other kind of fence. */
  won: number;
  other: number;
  /** The claim's size, and what it would have been. */
  size: number;
  otherSize: number;
}

/** Claims whose group would have done better or worse with the other kind of boundary, biggest difference first. */
export function boundaryCalls(land: Land, played: Played, r: Resolution): BoundaryCall[] {
  const worthOf = (x: Resolution, group: number) =>
    x.claims.reduce((sum, c) => sum + (c.group === group ? c.worth : 0), 0);
  return played.claims
    .flatMap((c, k): BoundaryCall[] => {
      const [h, ...rest] = c.planes;
      const touching = discOf(c.reach).flatMap(([dx, dy]): Point[] => {
        const p: Point = [c.anchor[0] + dx, c.anchor[1] + dy];
        const counts = onMap(land.half, p) && onBoundary(h, p) && satisfiesAll(rest, p);
        return counts && land.owner[indexOf(land.half, p)] === FREE && !isFlooded(played.zone, p) ? [p] : [];
      });
      if (!touching.length) return [];
      const turned: HalfPlane = { ...h, boundary: h.boundary === "solid" ? "dashed" : "solid" };
      const claims = played.claims.map((x, i) => (i === k ? { ...x, planes: [turned, ...rest] } : x));
      const other = resolveRound(land, played.zone, claims);
      const holder = (x: Resolution, p: Point) => {
        const t = x.taken.find((o) => o.cell === indexOf(land.half, p));
        return t && x.claims[t.by].group;
      };
      const at = touching.find((p) => (holder(r, p) === c.group) !== (holder(other, p) === c.group));
      const [won, would] = [worthOf(r, c.group), worthOf(other, c.group)];
      if (!at || won === would) return [];
      return [{ claim: k, at, was: h.boundary, won, other: would, size: r.claims[k].cells.length, otherSize: other.claims[k].cells.length }]; // prettier-ignore
    })
    .sort((a, b) => Math.abs(b.won - b.other) - Math.abs(a.won - a.other) || a.claim - b.claim);
}

/** The best moments of the round just played, the most interesting first. */
export function analyzeRound(s: State): Highlight[] {
  const { last, half } = s;
  if (!last) return [];
  const land = landOf(half, last);
  const r = resolveRound(land, last.zone, last.claims);
  const name = (seat: number) => s.players[seat]?.name ?? "Someone";
  const out: Highlight[] = [];

  for (const c of r.contests.filter((x) => x.winner !== null).slice(0, 2)) {
    const winner = r.claims[c.winner!];
    const loser = r.claims[c.claims.find((k) => r.claims[k].group !== winner.group)!];
    out.push({
      kind: "contest",
      text: `${name(winner.seat)}'s ${winner.cells.length}-point fence beat ${name(loser.seat)}'s ${loser.cells.length}-point fence and won ${count(c.cells.length, "contested point")}.`,
      seats: [winner.seat, loser.seat],
      at: middle(half, c.cells),
      question: `Both fences covered ${pointText(pointAt(half, c.cells[0]))}. Put it into both inequalities. Why did the smaller claim get it?`,
    });
  }

  const [call] = boundaryCalls(land, last, r);
  if (call) {
    const claim = last.claims[call.claim];
    const other = call.was === "solid" ? "dashed" : "solid";
    const better = call.other > call.won;
    const verb = call.was === "solid" ? "was included" : "was left out";
    out.push({
      kind: "boundary",
      text: `${pointText(call.at)} is on ${name(claim.seat)}'s ${call.was} fence, $${toInequalityTex(claim.planes[0])}$, so it ${verb}. A ${other} fence would have claimed ${call.otherSize}, not ${call.size}, and won ${better ? "more" : "less"}.`,
      seats: [claim.seat],
      at: call.at,
      question: `${pointText(call.at)} was on the boundary. Would a ${other} line have won it? Test it.`,
    });
  }

  const near = pairs(last.claims);
  const parallel = near.find(({ ha, hb }) => isParallel(ha.dir, hb.dir) && !onBoundary(ha, hb.stake));
  if (parallel)
    out.push({
      kind: "parallel",
      text: `${name(parallel.a.seat)} and ${name(parallel.b.seat)} built parallel fences: $${toInequalityTex(parallel.ha)}$ and $${toInequalityTex(parallel.hb)}$.`,
      seats: [parallel.a.seat, parallel.b.seat],
      at: parallel.a.anchor,
      question: "These two fences are parallel. Can the land they claim ever overlap?",
    });
  const square = near.find(
    ({ ha, hb }) => isPerpendicular(ha.dir, hb.dir) && reduced(ha.dir).run > 0 && reduced(hb.dir).run > 0 && ha.dir.rise !== 0, // prettier-ignore
  );
  if (square)
    out.push({
      kind: "perpendicular",
      text: `${name(square.a.seat)}'s and ${name(square.b.seat)}'s fences are perpendicular: $${toInequalityTex(square.ha)}$ and $${toInequalityTex(square.hb)}$.`,
      seats: [square.a.seat, square.b.seat],
      at: square.a.anchor,
      question: "These two fences meet at a right angle. What do you notice about their slopes?",
    });

  const drowned = r.claims.filter((c) => c.flooded > 0).sort((a, b) => b.flooded - a.flooded);
  if (drowned.length && last.zone)
    out.push({
      kind: "flood",
      text: `${count(
        drowned.reduce((sum, c) => sum + c.flooded, 0),
        "point",
      )} would have been claimed, but the flood covered them: $${toSystemTex(last.zone.planes)}$.`,
      seats: drowned.slice(0, 3).map((c) => c.seat),
      question: `What does ${toSystemText(last.zone.planes)} mean on this map? Name a point just outside the flood.`,
    });
  const boom = [...r.claims].sort((a, b) => b.boom - a.boom || a.seat - b.seat)[0];
  if (boom?.boom)
    out.push({
      kind: "boom",
      text: `${name(boom.seat)} made the most of the boom: ${boom.boom} extra points from it.`,
      seats: [boom.seat],
      at: last.claims[r.claims.indexOf(boom)].anchor,
      question: `The boom was ${toSystemText(last.zone!.planes)}. How would you aim a fence to fit inside it?`,
    });

  const tie = r.contests.find((c) => c.winner === null);
  if (tie) {
    const [a, b] = tie.claims.map((k) => r.claims[k]);
    out.push({
      kind: "tie",
      text: `Stalemate: ${name(a.seat)} and ${name(b.seat)} both claimed ${a.cells.length} points, so ${count(tie.cells.length, "point")} stayed free.`,
      seats: [a.seat, b.seat],
      at: middle(half, tie.cells),
      question:
        "Two claims were the same size, so nobody got the overlap. What small change would have broken the tie?",
    });
  }
  return out;
}

const ALWAYS = [
  "What does y < −3 mean on this map?",
  "Which points are on a fence? How do you know whether they count?",
  "How would you shrink a claim without losing the gem you want?",
];

/** One at a time on the projector: those about this round, then one that always works. */
export const questionsFor = (s: State): string[] => {
  const found = analyzeRound(s).map((h) => h.question);
  // A different kind of question leads each round, if there's a choice.
  const turn = found.length ? s.round % found.length : 0;
  return [...new Set([...found.slice(turn), ...found.slice(0, turn), ALWAYS[s.round % ALWAYS.length]])];
};

// ---------- Awards ----------

export type AwardId = "cartographer" | "tightest" | "boom" | "tide" | "frontier";

export interface Award {
  id: AwardId;
  /** Seats, or group numbers for a team award. Ties share it. */
  winners: number[];
  value: number;
}

interface Totals {
  key: number;
  worth: number;
  wonWorth: number;
  claimed: number;
  boom: number;
  contested: number;
  best: number;
}

const MEASURES: Record<AwardId, (t: Totals) => number> = {
  cartographer: (t) => t.worth,
  // Points won for every 10 claimed, to one decimal place. A single lucky point isn't a habit.
  tightest: (t) => (t.claimed >= 5 ? Math.round((100 * t.wonWorth) / t.claimed) / 10 : 0),
  boom: (t) => t.boom,
  tide: (t) => t.contested,
  frontier: (t) => t.best,
};

function best(all: readonly Totals[]): Award[] {
  return (Object.keys(MEASURES) as AwardId[]).flatMap((id) => {
    const value = Math.max(0, ...all.map(MEASURES[id]));
    return value ? [{ id, value, winners: all.filter((t) => MEASURES[id](t) === value).map((t) => t.key) }] : [];
  });
}

export function awardsOf(s: State): { players: Award[]; teams: Award[] } {
  const everyone = present(s);
  const sum = (group: number): Totals => {
    const team = s.players.filter((p) => p.group === group);
    const add = (f: (p: (typeof team)[number]) => number) => team.reduce((n, p) => n + f(p), 0);
    return {
      key: group,
      worth: add((p) => p.worth),
      wonWorth: add((p) => p.wonWorth),
      claimed: add((p) => p.claimed),
      boom: add((p) => p.boom),
      contested: add((p) => p.contested),
      best: Math.max(0, ...team.map((p) => p.best)),
    };
  };
  return {
    players: best(everyone.map((p) => ({ ...p, key: p.seat }))),
    teams: hasTeams(s) ? best(s.groups.map((_, g) => sum(g))) : [],
  };
}
