/**
 * Who gets what at the end of a round, always in this order:
 * 1. base points: 2 for each person fooled (3 for a Perfect Liar), and 3 for picking the right card;
 * 2. the last round doubles those points, but never chips;
 * 3. wagers, one player at a time in order of player id. Right: the bank pays the chips. Wrong: the chips, or
 *    whatever they have left, go to the authors of the card they picked. Nobody drops below 0.
 */
import { isTarget, planOf, POINTS, present, votersOf, type State } from "./state";

export interface Stake {
  id: string;
  chips: number;
  right: boolean;
  /** Who wrote the card they picked. Nobody, for the game's own. */
  authors: readonly string[];
}

export interface Payout {
  id: string;
  /** What they bet. */
  chips: number;
  right: boolean;
  /** Won from the bank, or really lost. */
  moved: number;
  /** Where lost chips went. Empty means they vanished. */
  to: { id: string; chips: number }[];
}

const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Step 3. `scores` is what everyone has after steps 1 and 2. */
export function settleChips(scores: Readonly<Record<string, number>>, stakes: readonly Stake[]) {
  const have: Record<string, number> = { ...scores };
  let bank = 0;
  let vanished = 0;
  const payouts = [...stakes]
    .sort((a, b) => byId(a.id, b.id))
    .map(({ id, chips, right, authors }): Payout => {
      if (right) {
        have[id] = (have[id] ?? 0) + chips;
        bank += chips;
        return { id, chips, right, moved: chips, to: [] };
      }
      const lost = Math.min(chips, have[id] ?? 0);
      have[id] = (have[id] ?? 0) - lost;
      if (!authors.length) vanished += lost;
      const each = authors.length ? Math.floor(lost / authors.length) : 0;
      const to = [...authors]
        .sort(byId)
        .map((a, i) => ({ id: a, chips: each + (i === 0 ? lost - each * authors.length : 0) }))
        .filter((t) => t.chips > 0);
      for (const t of to) have[t.id] = (have[t.id] ?? 0) + t.chips;
      return { id, chips, right, moved: lost, to };
    });
  return { scores: have, payouts, bank, vanished };
}

export interface Settlement {
  /** Points from steps 1 and 2, by where they came from. */
  fool: Record<string, number>;
  liar: Record<string, number>;
  found: Record<string, number>;
  payouts: Payout[];
  bank: number;
  vanished: number;
  /** Everything together: how each score changes. */
  gains: Record<string, number>;
}

/** Did this player's fake match the truth at their target? */
export const perfectLiar = (s: State, id: string) => {
  const e = s.entries[id];
  return e?.challenge?.k === "match" && e.fake !== null && !!e.hit;
};

export function settleRound(s: State): Settlement {
  const { multiplier, mechanics } = planOf(s);
  const [fool, liar, found]: Record<string, number>[] = [{}, {}, {}];
  const give = (to: Record<string, number>, id: string, points: number) => {
    to[id] = (to[id] ?? 0) + points * multiplier;
  };
  const stakes: Stake[] = [];
  for (const pod of s.pods)
    pod.cards.forEach((card, i) => {
      const voters = votersOf(s, pod, i);
      const right = isTarget(card);
      if (right) for (const v of voters) give(found, v.id, POINTS.truth);
      else
        for (const a of card.authors) {
          give(fool, a, POINTS.fool * voters.length);
          if (perfectLiar(s, a)) give(liar, a, POINTS.liar * voters.length);
        }
      if (mechanics.wagers)
        for (const v of voters) {
          const chips = s.ballots[v.id].wager ?? 0;
          if (chips > 0) stakes.push({ id: v.id, chips, right, authors: right ? [] : card.authors });
        }
    });
  const gains: Record<string, number> = {};
  for (const part of [fool, liar, found]) for (const [id, n] of Object.entries(part)) gains[id] = (gains[id] ?? 0) + n;
  if (!stakes.length) return { fool, liar, found, payouts: [], bank: 0, vanished: 0, gains };

  const before = Object.fromEntries(s.players.map((p) => [p.id, p.score]));
  const { scores, payouts, bank, vanished } = settleChips(
    Object.fromEntries(s.players.map((p) => [p.id, p.score + (gains[p.id] ?? 0)])),
    stakes,
  );
  for (const [id, score] of Object.entries(scores)) {
    const gain = score - (before[id] ?? 0);
    if (gain || id in gains) gains[id] = gain;
  }
  return { fool, liar, found, payouts, bank, vanished, gains };
}

/** The most one player could gain in the round coming up, and how many chips the class could bet. */
export function stakesAhead(s: State, round: number) {
  const plan = s.plan[round - 1];
  const players = present(s).length;
  const rivals = Math.max(0, Math.min(s.settings.podSize, players) - 1);
  const { maxWager } = s.settings;
  const each = (POINTS.fool + (plan.mechanics.matchPoint ? POINTS.liar : 0)) * plan.multiplier + maxWager;
  return {
    most: POINTS.truth * plan.multiplier + maxWager + rivals * each,
    chips: maxWager * players,
  };
}
