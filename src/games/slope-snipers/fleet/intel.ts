/** Working things out from what a student has been told. Runs in their browser, on their own view only. */
import { cross, isOnLine, lineText } from "../../../core/math";
import { equationOf, type Point } from "../board";
import { clueLine, type PlacedLine } from "./events";
import type { PlayerView } from "./game";

/** Does a line stay off the board completely? True when all four corners are on the same side of it. */
export function misses({ from: [x, y], rise, run }: PlacedLine, size: number): boolean {
  const sides = [-size, size].flatMap((cx) => [-size, size].map((cy) => Math.sign((cx - x) * rise - (cy - y) * run)));
  return sides[0] !== 0 && sides.every((s) => s === sides[0]);
}

/** The whole-number point where two lines meet, or null. */
export function crossing(a: PlacedLine, b: PlacedLine): Point | null {
  const det = cross(a, b);
  if (det === 0) return null;
  const k = (b.from[0] - a.from[0]) * b.rise - (b.from[1] - a.from[1]) * b.run;
  // The point is a.from + (k / det) × (run, rise). Divide only when it comes out whole.
  if ((k * a.run) % det !== 0 || (k * a.rise) % det !== 0) return null;
  return [a.from[0] + (k * a.run) / det, a.from[1] + (k * a.rise) / det];
}

/** Every grid point where two of these lines meet, once each. Lines from the same spot say nothing by meeting there. */
export function crossings(lines: PlacedLine[]): Point[] {
  const out = new Map<string, Point>();
  lines.forEach((a, i) => {
    for (const b of lines.slice(i + 1)) {
      if (String(a.from) === String(b.from)) continue;
      const p = crossing(a, b);
      if (p) out.set(String(p), p);
    }
  });
  return [...out.values()];
}

/**
 * Grid points worth a look: where a line of mine that hit an owner meets another line that could have hit the
 * same vault. All of my own lines meet at my base, so the other line is a public one that hit something. Clues
 * from before the owner last hid don't count, and neither do the owner's own lines. Lines are as they flew, moved along
 * with any drift since. A vault its owner moved is still a surprise, so a ring is only ever a "maybe".
 */
export function hintSpots(view: PlayerView, me: string): { owner: string; at: Point }[] {
  const base = view.players.find((p) => p.id === me)?.base;
  if (!base || !view.mine) return [];
  const bases = view.players.flatMap((p) => (p.base ? [String(p.base)] : []));
  return view.players.flatMap((owner) => {
    if (owner.id === me || !owner.base) return [];
    const hits = view.mine!.log.flatMap((e): PlacedLine[] =>
      e[0] >= owner.since && e[1] === "fire" && e[4].some((h) => h[0] === owner.id)
        ? [clueLine(view, e[0], base, { rise: e[2], run: e[3] })]
        : [],
    );
    if (!hits.length) return [];
    const others = view.scorch
      .filter((s) => String(s.from) !== String(base) && String(s.from) !== String(owner.base))
      .flatMap((s) =>
        s.shots.flatMap(([volley, rise, run, n]): PlacedLine[] =>
          n > 0 && volley >= owner.since ? [clueLine(view, volley, s.from, { rise, run })] : [],
        ),
      );
    return crossings([...hits, ...others])
      .filter(
        (p) =>
          p.every((c) => Math.abs(c) <= view.size) &&
          !bases.includes(String(p)) &&
          hits.some((h) => isOnLine(h.from, h, p)),
      )
      .map((at) => ({ owner: owner.id, at }));
  });
}

/** A line that a student knows held a vault, where it is now. */
export interface Found {
  key: string;
  line: PlacedLine;
  /** What it found, in a few words. */
  what: string;
}

/** Every line a student knows held a vault: their own hits and scans, then the public hits. Newest first. */
export function clueLines(view: PlayerView, me: string): Found[] {
  const base = view.players.find((p) => p.id === me)?.base;
  if (!base || !view.mine) return [];
  const since = (id: string) => view.players.find((p) => p.id === id)?.since ?? Infinity;
  const name = (id: string) => view.players.find((p) => p.id === id)?.name;
  const found: (Omit<Found, "key"> & { volley: number })[] = view.mine.log.flatMap((e) => {
    const line = clueLine(view, e[0], base, { rise: e[2], run: e[3] });
    if (e[1] === "scan") return e[4] ? [{ volley: e[0], line, what: "your scan" }] : [];
    const names = [...new Set(e[4].filter((h) => e[0] >= since(h[0])).map((h) => name(h[0])))];
    return names.length ? [{ volley: e[0], line, what: `you hit ${names.join(" and ")}` }] : [];
  });
  for (const s of view.scorch) {
    if (String(s.from) === String(base)) continue;
    const by = view.players.find((p) => String(p.base) === String(s.from))?.name;
    for (const [volley, rise, run, hits] of s.shots)
      if (hits)
        found.push({ volley, line: clueLine(view, volley, s.from, { rise, run }), what: `${by ?? "someone"} hit` });
  }
  const seen = new Set<string>();
  return found
    .sort((a, b) => b.volley - a.volley)
    .flatMap(({ line, what }) => {
      const key = lineText(equationOf(line.from, line));
      if (seen.has(key) || misses(line, view.size)) return [];
      seen.add(key);
      return [{ key, line, what }];
    });
}
