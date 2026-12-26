/** Who gets which point. Pure, so the projector and every device can work out the same show from the same claims. */
import { FREE, pointAt, regionOf, worthOf, type Claim, type Land, type ZoneEvent } from "./map";

export interface PlayedClaim extends Claim {
  seat: number;
  group: number;
  reach: number;
}

export interface ClaimResult {
  seat: number;
  group: number;
  /** Every free point it covers. How many there are decides who wins a contested one. */
  cells: number[];
  /** Points it would have covered without the flood. */
  flooded: number;
  won: number[];
  /** Won against another group's claim. */
  contested: number[];
  /** What the points it won are worth. */
  worth: number;
  /** How much of that came from a boom zone. */
  boom: number;
}

export interface Taken {
  cell: number;
  /** Position in `claims`. */
  by: number;
  value: number;
}

/** Points that the same claims fought over. */
export interface Contest {
  cells: number[];
  worth: number;
  /** Positions in `claims`, tightest first. */
  claims: number[];
  /** The winner, or null for a tie. */
  winner: number | null;
}

export interface Resolution {
  claims: ClaimResult[];
  taken: Taken[];
  /** Points left free because equal claims from different groups tied. */
  disputed: number[];
  /** Biggest first. */
  contests: Contest[];
}

export function resolveRound(land: Land, zone: ZoneEvent | null, played: readonly PlayedClaim[]): Resolution {
  const claims = played.map((c): ClaimResult => {
    const { cells, flooded } = regionOf(land, zone, c, c.reach);
    return { seat: c.seat, group: c.group, cells, flooded: flooded.length, won: [], contested: [], worth: 0, boom: 0 };
  });
  const covering = new Map<number, number[]>();
  claims.forEach((c, k) =>
    c.cells.forEach((i) => {
      const list = covering.get(i);
      if (list) list.push(k);
      else covering.set(i, [k]);
    }),
  );
  /** Tightest first. Equal ones go by seat, so the order never depends on who was faster. */
  const tighter = (a: number, b: number) =>
    claims[a].cells.length - claims[b].cells.length || claims[a].seat - claims[b].seat;

  const taken: Taken[] = [];
  const disputed: number[] = [];
  const contests = new Map<string, Contest>();
  for (const [cell, list] of [...covering].sort((a, b) => a[0] - b[0])) {
    list.sort(tighter);
    const best = claims[list[0]];
    const contested = list.some((k) => claims[k].group !== best.group);
    // Only another group with an equally small claim can spoil it.
    const tie = list.some((k) => claims[k].group !== best.group && claims[k].cells.length === best.cells.length);
    const value = worthOf(land, zone, cell);
    if (tie) disputed.push(cell);
    else {
      taken.push({ cell, by: list[0], value });
      best.won.push(cell);
      best.worth += value;
      best.boom += value - land.value[cell];
      if (contested) best.contested.push(cell);
    }
    if (contested) {
      const key = list.join();
      const c = contests.get(key) ?? { cells: [], worth: 0, claims: list, winner: tie ? null : list[0] };
      c.cells.push(cell);
      c.worth += value;
      contests.set(key, c);
    }
  }
  return {
    claims,
    taken,
    disputed,
    contests: [...contests.values()].sort((a, b) => b.worth - a.worth || a.cells[0] - b.cells[0]),
  };
}

/** The map after a round. */
export function applyRound(land: Land, r: Resolution): { owner: number[]; value: number[] } {
  const owner = [...land.owner];
  const value = [...land.value];
  for (const t of r.taken) {
    if (owner[t.cell] !== FREE) throw new Error(`Point ${pointAt(land.half, t.cell).join()} is already owned`);
    owner[t.cell] = r.claims[t.by].group;
    value[t.cell] = t.value;
  }
  return { owner, value };
}
