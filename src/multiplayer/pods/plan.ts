/**
 * Who plays whom in each round of a game made of small groups. Pure and seeded: the same input always gives the same
 * plan. `shuffle` keeps mixing the class so people meet new opponents; `bracket` is a ladder, where the leaders play
 * the leaders. Nobody is ever knocked out: with more players than seats, a few sit out and take turns doing it.
 */
import { shuffle, streamFor } from "../../core/math";

export const MAX_PODS = 4;
export type PodMode = "shuffle" | "bracket";
export type PodCount = "auto" | 1 | 2 | 3 | 4;

export const TIERS = ["Gold", "Silver", "Bronze", "Copper"] as const;
export type Tier = (typeof TIERS)[number];

/** One finished round. `bench` is everyone who sat it out, including those who came too late to play. */
export interface PodRound {
  pods: readonly (readonly string[])[];
  bench: readonly string[];
}

export interface PodStanding {
  id: string;
  points: number;
  /** Their place in their pod last round, from 1. Leave it out if they sat out. */
  lastPlace?: number;
}

export interface PlanInput {
  /** Everyone who wants to play, in an order that doesn't change, such as when they joined. */
  players: readonly string[];
  podCount: PodCount;
  maxPodSize: number;
  /** What `auto` aims for. */
  preferredPodSize?: number;
  mode: PodMode;
  /** The round being planned, from 1. */
  level: number;
  standings: readonly PodStanding[];
  /** The rounds before it, oldest first. */
  history: readonly PodRound[];
  seed: number;
  /** In a bracket, this is the last round, and its top pod plays for the championship. */
  finals?: boolean;
}

export interface PlannedPod {
  /** From 1. */
  id: number;
  name: string;
  /** Set in a bracket from round 2 on. */
  tier: Tier | null;
  championship: boolean;
  players: string[];
}

export interface PodPlan {
  pods: PlannedPod[];
  bench: string[];
}

/** How many pods there will be. A pod of one is made only when there's one player. */
export function podsFor(players: number, podCount: PodCount, preferredPodSize = 4): number {
  if (players <= 0) return 0;
  const want = podCount === "auto" ? Math.ceil(players / preferredPodSize) : podCount;
  return Math.max(1, Math.min(want, MAX_PODS, Math.floor(players / 2)));
}

/** As even as possible, with the bigger pods first. */
export function podSizes(players: number, pods: number, maxPodSize: number): number[] {
  const playing = Math.min(players, pods * maxPodSize);
  return Array.from({ length: pods }, (_, i) => Math.floor(playing / pods) + (i < playing % pods ? 1 : 0));
}

const pairOf = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** How often two players have shared a pod. The last round counts three times, so nobody meets twice in a row. */
export function meetings(history: readonly PodRound[]): Map<string, number> {
  const met = new Map<string, number>();
  history.forEach((round, r) => {
    const weight = r === history.length - 1 ? 3 : 1;
    for (const pod of round.pods)
      for (let i = 0; i < pod.length; i++)
        for (let j = i + 1; j < pod.length; j++) {
          const key = pairOf(pod[i], pod[j]);
          met.set(key, (met.get(key) ?? 0) + weight);
        }
  });
  return met;
}

const costWith = (met: Map<string, number>, player: string, others: readonly string[]) =>
  others.reduce((sum, o) => sum + (o === player ? 0 : (met.get(pairOf(player, o)) ?? 0)), 0);
const costOf = (met: Map<string, number>, pods: readonly (readonly string[])[]) =>
  pods.reduce((sum, pod) => sum + pod.reduce((s, p) => s + costWith(met, p, pod), 0) / 2, 0);

export function deal<T>(list: readonly T[], sizes: readonly number[]): T[][] {
  let at = 0;
  return sizes.map((n) => list.slice(at, (at += n)));
}

const CANDIDATES = 200;

/** The split with the fewest repeat meetings: the best of many random ones, improved by swapping pairs of players. */
function mix(players: readonly string[], sizes: readonly number[], history: readonly PodRound[], rng: () => number) {
  const met = meetings(history);
  let best = deal(shuffle(rng, players), sizes);
  let cost = costOf(met, best);
  for (let i = 1; i < CANDIDATES && cost > 0; i++) {
    const next = deal(shuffle(rng, players), sizes);
    const c = costOf(met, next);
    if (c < cost) [best, cost] = [next, c];
  }
  for (let better = cost > 0; better;) {
    better = false;
    for (let a = 0; a < best.length; a++)
      for (let b = a + 1; b < best.length; b++)
        for (let i = 0; i < best[a].length; i++)
          for (let j = 0; j < best[b].length; j++) {
            const [p, q] = [best[a][i], best[b][j]];
            const before = costWith(met, p, best[a]) + costWith(met, q, best[b]);
            const [left, right] = [best[a].filter((x) => x !== p), best[b].filter((x) => x !== q)];
            if (costWith(met, q, left) + costWith(met, p, right) >= before) continue;
            best[a][i] = q;
            best[b][j] = p;
            better = true;
          }
  }
  return best;
}

/** Splits everyone into teams of up to `size`, as even as possible, keeping apart those who've been together before. */
export function mixTeams(
  players: readonly string[],
  size: number,
  history: readonly PodRound[],
  seed: number,
): string[][] {
  const sizes = podSizes(players.length, Math.ceil(players.length / size), size);
  return mix(players, sizes, history, streamFor(`teams:${history.length}`, seed));
}

/**
 * Who sits out. Nobody does it twice in a row if that can be helped, then those who have done it least, then chance.
 * In the finals the leaders come before chance, so the championship isn't missing them by bad luck.
 */
function chooseBench(input: PlanInput, count: number, rng: () => number): Set<string> {
  const { players, history, finals, maxPodSize } = input;
  const last = new Set(history.at(-1)?.bench);
  const times = (id: string) => history.filter((r) => r.bench.includes(id)).length;
  const leaders = new Set(finals ? ranked(input, players, rng).slice(0, maxPodSize) : []);
  const order = shuffle(rng, players).sort(
    (a, b) => +last.has(a) - +last.has(b) || +leaders.has(a) - +leaders.has(b) || times(a) - times(b),
  );
  return new Set(order.slice(0, count));
}

/** Most points first. Ties go to whoever placed better last round, then chance. */
function ranked({ standings }: PlanInput, players: readonly string[], rng: () => number): string[] {
  const of = new Map(standings.map((s) => [s.id, s]));
  const place = (id: string) => of.get(id)?.lastPlace ?? Infinity;
  return shuffle(rng, players).sort((a, b) => {
    const points = (of.get(b)?.points ?? 0) - (of.get(a)?.points ?? 0);
    return points || (place(a) === place(b) ? 0 : place(a) - place(b));
  });
}

export function planPods(input: PlanInput): PodPlan {
  const { players, podCount, maxPodSize, preferredPodSize = Math.min(4, maxPodSize), mode, level, history, seed } = input; // prettier-ignore
  const count = podsFor(players.length, podCount, preferredPodSize);
  const sizes = podSizes(players.length, count, maxPodSize);
  const seats = sizes.reduce((a, b) => a + b, 0);
  const bench = chooseBench(input, players.length - seats, streamFor(`bench:${level}`, seed));
  const playing = players.filter((p) => !bench.has(p));
  const rng = streamFor(`pods:${level}`, seed);
  const ladder = mode === "bracket" && level > 1;
  const groups = ladder
    ? deal(ranked(input, playing, rng), sizes)
    : mix(playing, sizes, mode === "shuffle" ? history : [], rng);
  const order = new Map(players.map((p, i) => [p, i]));
  return {
    pods: groups.map((group, i) => {
      const championship = ladder && !!input.finals && i === 0;
      const tier = ladder ? TIERS[i] : null;
      // Listed in joining order, so the list says nothing about rank and `seatsOf` can rotate it.
      const ids = [...group].sort((a, b) => order.get(a)! - order.get(b)!);
      return { id: i + 1, name: tier ?? `Pod ${i + 1}`, tier, championship, players: ids };
    }),
    bench: players.filter((p) => bench.has(p)),
  };
}

/** A pod's players in their seats, one seat further on each round. Null is an empty seat. */
export function seatsOf(players: readonly string[], seats: number, level: number): (string | null)[] {
  const out = Array<string | null>(seats).fill(null);
  players.forEach((p, i) => (out[(i + level - 1) % seats] = p));
  return out;
}

export type Movement = "up" | "down" | "same";

/** Which way a player moved on the ladder. Null if they weren't on it in both rounds. Lower pod numbers are higher. */
export function movementOf(before: number | null, now: number | null): Movement | null {
  if (before === null || now === null) return null;
  return now < before ? "up" : now > before ? "down" : "same";
}

export interface PodSettings {
  podCount: PodCount;
  preferredPodSize: number;
  maxPodSize: number;
  mode: PodMode;
  finals: boolean;
  levels: number;
}

const listed = (names: readonly string[]) => names.join("/");

/** Each round in a few words, for the setup page. */
export function roundPlan({ podCount, mode, finals, levels }: PodSettings): { label: string; text: string }[] {
  const tiers = TIERS.slice(0, podCount === "auto" ? MAX_PODS : podCount);
  return Array.from({ length: levels }, (_, i) => {
    const text =
      mode === "shuffle"
        ? i === 0
          ? "random pods"
          : "new pods, new opponents"
        : i === 0
          ? "random pods"
          : finals && i === levels - 1
            ? "Finals"
            : `${listed(tiers)} by points`;
    return { label: `R${i + 1}`, text };
  });
}

/** What will happen with this many players, and advice if something else would suit them better. */
export function podAdvice(players: number, s: PodSettings): string[] {
  if (!Number.isFinite(players) || players < 1) return [];
  const pods = podsFor(players, s.podCount, s.preferredPodSize);
  const sizes = podSizes(players, pods, s.maxPodSize);
  const bench = players - sizes.reduce((a, b) => a + b, 0);
  const who = players === 1 ? "1 player" : `${players} players`;
  const notes = [
    `${who}: ${pods === 1 ? "1 pod" : `${pods} pods`} of ${[...new Set(sizes)].join(" or ")}${bench ? `, and ${bench} watching each round, taking turns` : ""}.`,
  ];
  const auto = podsFor(players, "auto", s.preferredPodSize);
  if (s.podCount !== "auto" && auto > pods) notes.push(`${auto} pods would let more people play at once.`);
  if (s.mode === "bracket" && pods === 1 && players > 1) notes.push("A bracket needs two pods or more to climb.");
  return notes;
}
