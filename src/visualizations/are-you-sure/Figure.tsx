import type { Drawing, XY } from "./drawings";
import { drawingOf, sizeOf, type Pose } from "./drawings";
import { rename, type GeoProof } from "./geoProofs";

const PAD = 30;
const EDGE = 6;
const TONES = ["var(--cyan)", "var(--purple)"];

const unit = ([x, y]: XY): XY => {
  const d = Math.hypot(x, y) || 1;
  return [x / d, y / d];
};
const d = (points: readonly XY[]) =>
  points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");

/** The directions of the lines at a point, from the smallest angle. */
function waysFrom(drawing: Drawing, [x, y]: XY, at: (n: string) => XY): number[] {
  const ways: number[] = [];
  for (const { ends } of drawing.lines) {
    const [p, q] = ends.map(at);
    const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const along = ((x - p[0]) * (q[0] - p[0]) + (y - p[1]) * (q[1] - p[1])) / length ** 2;
    const off = Math.abs((x - p[0]) * (q[1] - p[1]) - (y - p[1]) * (q[0] - p[0])) / length;
    if (off > 0.5 || along < -0.01 || along > 1.01) continue;
    for (const end of [p, q]) if (Math.hypot(end[0] - x, end[1] - y) > 1) ways.push(Math.atan2(end[1] - y, end[0] - x));
  }
  return ways.sort((a, b) => a - b);
}

/** Where an angle's letter goes: the middle, or the middle of its widest part if a line runs through it. */
function insideOf(
  drawing: Drawing,
  corner: XY,
  middle: XY,
  half: number,
  at: (n: string) => XY,
): { way: XY; half: number } {
  const from = Math.atan2(middle[1], middle[0]);
  const turn = (a: number) => Math.atan2(Math.sin(a - from), Math.cos(a - from));
  const cuts = waysFrom(drawing, corner, at)
    .map(turn)
    .filter((a) => Math.abs(a) < half - 0.02);
  const edges = [-half, ...cuts.sort((a, b) => a - b), half];
  let best = 0;
  edges.slice(1).forEach((e, i) => {
    if (e - edges[i] > edges[best + 1] - edges[best] + 1e-9) best = i;
  });
  const way = from + (edges[best] + edges[best + 1]) / 2;
  return { way: [Math.cos(way), Math.sin(way)], half: (edges[best + 1] - edges[best]) / 2 };
}

/** The way out of a point that's furthest from every line there, for its letter. */
function wayOut(drawing: Drawing, name: string, at: (n: string) => XY): XY {
  const [x, y] = at(name);
  const ways = waysFrom(drawing, [x, y], at);
  // An angle's own letter is there already, so its corner is a last resort.
  const middles = Object.values(drawing.angles)
    .filter(([, v]) => v === name)
    .map(([p, , q]) => {
      const [u, w] = [p, q].map((n) => unit([at(n)[0] - x, at(n)[1] - y]));
      return Math.atan2(u[1] + w[1], u[0] + w[0]);
    });
  let best = { gap: -1, way: 0 };
  ways.forEach((from, i) => {
    const to = i + 1 < ways.length ? ways[i + 1] : ways[0] + 2 * Math.PI;
    const taken = middles.some((m) => [m, m + 2 * Math.PI].some((t) => t > from && t < to));
    const gap = to - from - (taken ? 10 : 0);
    if (gap > best.gap || i === 0) best = { gap, way: (from + to) / 2 };
  });
  return [Math.cos(best.way), Math.sin(best.way)];
}

/** Arrows and ticks across the middle of a line. */
function marksOn(a: XY, b: XY, arrows: number, ticks: number): string {
  const [ux, uy] = unit([b[0] - a[0], b[1] - a[1]]);
  const [mx, my] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const put = (along: number, across: number): XY => [mx + ux * along - uy * across, my + uy * along + ux * across];
  const spread = (n: number, i: number, gap: number) => (i - (n - 1) / 2) * gap;
  const shift = arrows && ticks ? 10 : 0;
  return [
    ...Array.from({ length: arrows }, (_, i) => {
      const s = spread(arrows, i, 7) + shift;
      return d([put(s - 4, -6), put(s + 3, 0), put(s - 4, 6)]);
    }),
    ...Array.from({ length: ticks }, (_, i) => {
      const s = spread(ticks, i, 6) - shift;
      return d([put(s, -6), put(s, 6)]);
    }),
  ].join("");
}

export interface GeoFigureProps {
  proof: GeoProof;
  pose: Pose;
  names: string;
  width: number;
  height: number;
  /** What to light up, in the proof's own letters: "a" is an angle, "AB" a side and "ABC" a triangle. */
  lit: readonly string[];
  label: string;
}

/** A proof's figure, with whatever the step being looked at is about lit up. */
export function GeoFigure({ proof, pose, names, width, height, lit, label }: GeoFigureProps) {
  const drawing = drawingOf(proof.id, pose);
  const all = Object.values(drawing.points);
  const [left, right] = [Math.min(...all.map((p) => p[0])), Math.max(...all.map((p) => p[0]))];
  const [low, high] = [Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[1]))];
  // Only named points need room outside for a letter.
  const pad = Object.keys(drawing.points).some((n) => /[A-Z]/.test(n)) ? PAD : EDGE;
  const scale = Math.min((width - 2 * pad) / (right - left), (height - 2 * pad) / (high - low), 34);
  const at = (n: string): XY => {
    const [x, y] = drawing.points[n];
    return [width / 2 + (x - (left + right) / 2) * scale, height / 2 - (y - (low + high) / 2) * scale];
  };
  const shapes = lit.filter((l) => /^[A-Z]{3,}$/.test(l));
  const sides = lit.filter((l) => /^[A-Z]{2}$/.test(l));
  const radius = Math.min(26, scale * 0.85);
  return (
    <svg className="ays-geo" width={width} height={height} role="img" aria-label={label}>
      {shapes.map((s, i) => (
        <path key={s} d={`${d([...s].map(at))}Z`} fill={TONES[i % 2]} fillOpacity={0.2} stroke="none" />
      ))}
      {drawing.lines.map(({ ends, arrows = 0, ticks = 0, added }) => {
        const [a, b] = ends.map(at);
        return (
          <g key={ends.join()} className="ays-geo-line">
            <path d={d([a, b])} strokeDasharray={added ? "7 6" : undefined} />
            {arrows + ticks > 0 && <path d={marksOn(a, b, arrows, ticks)} />}
          </g>
        );
      })}
      {sides.map((s) => (
        <path key={s} className="ays-geo-lit" d={d([...s].map(at))} />
      ))}
      {Object.entries(drawing.angles).map(([letter, [p, v, q]]) => {
        const c = at(v);
        const [u, w] = [p, q].map((n) => unit([at(n)[0] - c[0], at(n)[1] - c[1]]));
        const middle = unit([u[0] + w[0], u[1] + w[1]]);
        const half = (sizeOf(drawing, letter) * Math.PI) / 360;
        const square = drawing.square?.includes(letter);
        const on = lit.includes(letter);
        const r = square ? 13 : radius;
        const go = ([x, y]: XY, far: number): XY => [c[0] + x * far, c[1] + y * far];
        const [from, to] = [go(u, r), go(w, r)];
        const sweep = u[0] * w[1] - u[1] * w[0] > 0 ? 1 : 0;
        const edge = square
          ? d([from, [from[0] + w[0] * r, from[1] + w[1] * r], to])
          : `${d([from])}A${r} ${r} 0 0 ${sweep} ${to[0].toFixed(1)} ${to[1].toFixed(1)}`;
        // A narrow angle's letter goes further out, where there's room between its sides.
        const inside = insideOf(drawing, c, middle, half, at);
        const [x, y] = go(inside.way, Math.max(r + 12, 11 / Math.sin(inside.half)));
        return (
          <g key={letter} className={`ays-geo-angle${on ? " on" : ""}`}>
            <path className="ays-geo-fill" d={`${edge}L${c[0]} ${c[1]}Z`} />
            <path d={edge} />
            <text x={x} y={y}>
              {rename(letter, names)}
            </text>
          </g>
        );
      })}
      {Object.keys(drawing.points)
        .filter((n) => /[A-Z]/.test(n))
        .map((n) => {
          const [x, y] = at(n);
          const [ox, oy] = wayOut(drawing, n, at);
          return (
            <g key={n} className="ays-geo-point">
              <circle cx={x} cy={y} r={3.5} />
              <text x={x + ox * 16} y={y + oy * 16}>
                {rename(n, names)}
              </text>
            </g>
          );
        })}
    </svg>
  );
}
