/** A few things worth cheering besides the score. Anyone can win one, whatever team they're on. */
import type { Player, State } from "./state";

export type AwardRow = [name: string, why: string, seats: number[]];

const cells = (n: number) => `${n} cell${n === 1 ? "" : "s"}`;
const AWARDS: [name: string, of: (p: Player) => number, why: (n: number) => string][] = [
  ["Full Bloom", (p) => p.best, (n) => `${cells(n)} at the end of one round, the most of anyone`],
  ["Explorer", (p) => p.away, (n) => `${cells(n)} born in other colors' zones`],
  ["Rock Solid", (p) => p.still, (n) => `${cells(n)} in patterns that settled and stayed put`],
  ["Fresh Idea", (p) => p.rise, (n) => `${cells(n)} more than the round before`],
];

/** Ties share an award. If nobody did the thing, it isn't given. */
export function awardsFor({ players }: Pick<State, "players">): AwardRow[] {
  return AWARDS.flatMap(([name, of, why]): AwardRow[] => {
    const most = Math.max(0, ...players.map(of));
    if (!most) return [];
    return [[name, why(most), players.filter((p) => of(p) === most).map((p) => p.seat)]];
  });
}
