/** The order of the reveal. Phones and the projector both play this list, one beat at a time. */
import { perfectLiar, settleRound } from "./settle";
import { isTruths, planOf, playerOf, POINTS, promptOf, votersOf, type Player, type State } from "./state";

export interface Who {
  seat: number;
  name: string;
}

export type Beat =
  | { k: "drum" }
  | {
      k: "fake";
      card: number;
      /** One of the game's own. Nobody wrote it. */
      house: boolean;
      authors: Who[];
      voters: Who[];
      /** What each author gets. */
      points: number;
      mistake: { label: string; why: string } | null;
      agree: number[];
      /** Authors whose fake hit their match-point target, and what each gets on top. */
      liars?: (Who & { x: number })[];
      extra?: number;
    }
  | { k: "real"; card: number; voters: Who[]; points: number }
  /** Two Truths: a true card, and what each author gets for the people who accused it. */
  | { k: "true"; card: number; house: boolean; authors: Who[]; voters: Who[]; points: number }
  /** Two Truths: the imposter, with what was done to it. */
  | { k: "lie"; card: number; voters: Who[]; points: number; edit: { was: string; say: string; path: string | null } }
  | { k: "chips"; rows: ChipRow[]; pot: number; vanished: number };

export interface ChipRow extends Who {
  chips: number;
  right: boolean;
  /** Won from the bank, or really lost. */
  moved: number;
  to: (Who & { chips: number })[];
}

const who = ({ seat, name }: Player): Who => ({ seat, name });

/** A drumroll, the fakes from fewest votes to most, then the truth. */
export function buildRevealBeats(s: State, podId: number): Beat[] {
  const pod = s.pods[podId];
  if (!pod) return [];
  const { multiplier: times, mechanics } = planOf(s);
  const chips = mechanics.wagers ? [chipsBeat(s, pod.players)] : [];
  if (isTruths(s)) return [...truthsBeats(s, podId), ...chips];
  const { mistakes } = promptOf(s);
  const all = pod.cards.map((card, i) => ({ card, i, voters: votersOf(s, pod, i).map(who) }));
  const fakes = all
    .filter(({ card }) => card.kind !== "real")
    .sort((a, b) => a.voters.length - b.voters.length || a.i - b.i);
  const real = all.filter(({ card }) => card.kind === "real");
  return [
    { k: "drum" },
    ...fakes.map(({ card, i, voters }): Beat => {
      const m = mistakes[card.mistake];
      const house = card.kind === "house";
      return {
        k: "fake",
        card: i,
        house,
        authors: card.authors.flatMap((id) => playerOf(s, id) ?? []).map(who),
        voters,
        points: house ? 0 : POINTS.fool * times * voters.length,
        mistake: m ? { label: m.label, why: m.why } : null,
        agree: card.agree,
        ...liarsOf(s, card.authors, voters.length),
      };
    }),
    ...real.map(({ i, voters }): Beat => ({ k: "real", card: i, voters, points: POINTS.truth * times })),
    ...chips,
  ];
}

function liarsOf(s: State, authors: string[], votes: number) {
  const liars = authors.flatMap((id) => {
    const p = playerOf(s, id);
    const goal = s.entries[id]?.challenge;
    return p && goal?.k === "match" && perfectLiar(s, id) ? [{ ...who(p), x: goal.x0 }] : [];
  });
  return liars.length ? { liars, extra: POINTS.liar * planOf(s).multiplier * votes } : {};
}

/** A drumroll, the true cards from fewest accusations to most, then the imposter. */
function truthsBeats(s: State, podId: number): Beat[] {
  const pod = s.pods[podId];
  const { multiplier } = planOf(s);
  const all = pod.cards.map((card, i) => ({ card, i, voters: votersOf(s, pod, i).map(who) }));
  const trues = all
    .filter(({ card }) => card.kind === "true")
    .sort((a, b) => a.voters.length - b.voters.length || a.i - b.i);
  return [
    { k: "drum" },
    ...trues.map(({ card, i, voters }): Beat => {
      const authors = card.authors.flatMap((id) => playerOf(s, id) ?? []).map(who);
      const points = authors.length ? POINTS.fool * multiplier * voters.length : 0;
      return { k: "true", card: i, house: !card.authors.length, authors, voters, points };
    }),
    ...all.flatMap(({ card, i, voters }): Beat[] => {
      if (!card.tamper) return [];
      const { was, say, path } = card.tamper;
      return [{ k: "lie", card: i, voters, points: POINTS.truth * multiplier, edit: { was, say, path } }];
    }),
  ];
}

/** Everyone's bets come out together, once the cards are settled. */
function chipsBeat(s: State, players: string[]): Beat {
  const named = (id: string) => who(playerOf(s, id)!);
  const mine = settleRound(s).payouts.filter((p) => players.includes(p.id));
  const rows = mine.map(({ id, chips, right, moved, to }): ChipRow => ({
    ...named(id),
    chips,
    right,
    moved,
    to: to.map((t) => ({ ...named(t.id), chips: t.chips })),
  }));
  return {
    k: "chips",
    rows,
    pot: rows.reduce((sum, r) => sum + r.chips, 0),
    vanished: rows.reduce((sum, r) => sum + (r.right || r.to.length ? 0 : r.moved), 0),
  };
}

export const lastBeat = (s: State) => Math.max(0, ...s.pods.map((_, i) => buildRevealBeats(s, i).length - 1));

/** How long each beat stays up when the reveal runs by itself. */
export function beatMs(s: State): number {
  const beats = s.pods.map((_, i) => buildRevealBeats(s, i)[s.beat]).filter((b) => b !== undefined);
  if (beats.some((b) => b.k === "real" || b.k === "lie" || b.k === "chips")) return 8000;
  if (beats.some((b) => b.k === "drum")) return 2600;
  return beats.some((b) => b.k === "fake" && b.mistake) ? 7500 : 5500;
}
