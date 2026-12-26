/** Floods and booms: a region described by one inequality, or two that make a band. */
import { satisfiesAll, shuffle, type Direction, type HalfPlane } from "../../core/math";
import { BASIC, FREE, onMap, pointAt, reachCounts, type Land, type Point, type ZoneEvent } from "./map";

/** How much of the free land near the action a zone covers. */
export const COVERAGE = [0.15, 0.3] as const;

/** Free points that someone could claim this round. */
export function actionPoints(land: Land, reaches: readonly number[]): number[] {
  const near = reachCounts(land, reaches);
  return land.owner.flatMap((g, i) => (g === FREE && near[i] ? [i] : []));
}

export const coverageOf = (land: Land, near: readonly number[], planes: readonly HalfPlane[]) =>
  near.length ? near.filter((i) => satisfiesAll(planes, pointAt(land.half, i))).length / near.length : 0;

/** The same line, held at a grid point that's on the map. Null if it has none there. */
function onto(half: number, [x, y]: Point, dir: Direction): Point | null {
  for (let k = 0; k <= 2 * half; k++)
    for (const by of [k, -k]) {
      const p: Point = [x + by * dir.run + 0, y + by * dir.rise + 0];
      if (onMap(half, p)) return p;
    }
  return null;
}

/**
 * A zone for this round, always the same for the same random numbers. Lines have simple slopes and cross the y-axis
 * (or the x-axis) at a whole number, so the challenge is reading the inequality. Null once there's no land left.
 */
export function makeZone(
  land: Land,
  reaches: readonly number[],
  { kind, band, rng }: { kind: ZoneEvent["kind"]; band: boolean; rng: () => number },
): ZoneEvent | null {
  const near = actionPoints(land, reaches);
  if (!near.length) return null;
  const { half } = land;
  const cuts = Array.from({ length: 4 * half + 1 }, (_, i) => i - 2 * half);
  const boundary = () => (rng() < 0.5 ? "solid" : "dashed") as HalfPlane["boundary"];
  let closest: { off: number; planes: HalfPlane[] } | null = null;
  // A band can be hard to fit late on, so fall back to a single fence before settling for a bad size.
  for (const two of band ? [true, false] : [false])
    for (const dir of shuffle(rng, BASIC)) {
      const stakeAt = (c: number): Point => (dir.run === 0 ? [c, 0] : [0, c]);
      for (const side of shuffle(rng, [1, -1] as const)) {
        const width = 3 + Math.floor(rng() * Math.max(2, half / 2));
        const [one, other] = [boundary(), boundary()];
        for (const c of shuffle(rng, cuts)) {
          const edge = onto(half, stakeAt(c), dir);
          const far = onto(half, stakeAt(c + (dir.run === 0 ? -side : side) * width), dir);
          if (!edge || (two && !far)) continue;
          const planes: HalfPlane[] = [{ stake: edge, dir, side, boundary: one }];
          if (two) planes.push({ stake: far!, dir, side: side === 1 ? -1 : 1, boundary: other });
          const covers = coverageOf(land, near, planes);
          if (covers >= COVERAGE[0] && covers <= COVERAGE[1]) return { kind, planes };
          const off = Math.max(COVERAGE[0] - covers, covers - COVERAGE[1]);
          if (!closest || off < closest.off) closest = { off, planes };
        }
      }
    }
  // Only when so few points are left that no line splits them well.
  return closest && { kind, planes: closest.planes };
}
