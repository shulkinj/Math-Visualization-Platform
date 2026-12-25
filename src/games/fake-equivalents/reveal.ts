/** The order of the reveal. Phones and the projector both play this list, one beat at a time. */
import { isDouble, playerOf, POINTS, promptOf, votersOf, type Player, type State } from "./state";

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
    }
  | { k: "real"; card: number; voters: Who[]; points: number };

const who = ({ seat, name }: Player): Who => ({ seat, name });

/** A drumroll, the fakes from fewest votes to most, then the truth. */
export function buildRevealBeats(s: State, podId: number): Beat[] {
  const pod = s.pods[podId];
  if (!pod) return [];
  const times = isDouble(s) ? 2 : 1;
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
      };
    }),
    ...real.map(({ i, voters }): Beat => ({ k: "real", card: i, voters, points: POINTS.truth * times })),
  ];
}

export const lastBeat = (s: State) => Math.max(0, ...s.pods.map((_, i) => buildRevealBeats(s, i).length - 1));

/** How long each beat stays up when the reveal runs by itself. */
export function beatMs(s: State): number {
  const beats = s.pods.map((_, i) => buildRevealBeats(s, i)[s.beat]).filter((b) => b !== undefined);
  if (beats.some((b) => b.k === "real")) return 8000;
  if (beats.some((b) => b.k === "drum")) return 2600;
  return beats.some((b) => b.k === "fake" && b.mistake) ? 7500 : 5500;
}
