/**
 * Half-planes with exact whole-number tests: everything on one side of a line, with or without the line itself.
 * A half-plane is kept as a point on its boundary (the stake) and a direction, so vertical lines need no special case.
 */
import { cross } from "./direction";
import { lineThrough, type Direction, type LatticePoint } from "./line";
import { add, mul, neg, rat, type Rat } from "./rational";

export interface HalfPlane {
  /** A point on the boundary. */
  readonly stake: LatticePoint;
  /** Run 1 to 6 with any rise, or run 0 and rise 1 for a vertical line. */
  readonly dir: Direction;
  /** +1 is above the line, or left of a vertical one. -1 is below, or right. */
  readonly side: 1 | -1;
  /** Solid includes the line itself (≤ or ≥). Dashed leaves it out (< or >). */
  readonly boundary: "solid" | "dashed";
}

/** cross(dir, P − stake): 0 on the line, positive above it (or left of a vertical one), negative on the other side. */
export const valueAt = ({ stake, dir }: Pick<HalfPlane, "stake" | "dir">, p: LatticePoint): number =>
  cross(dir, { run: p[0] - stake[0], rise: p[1] - stake[1] });

export const onBoundary = (h: Pick<HalfPlane, "stake" | "dir">, p: LatticePoint): boolean => valueAt(h, p) === 0;

export function satisfies(h: HalfPlane, p: LatticePoint): boolean {
  const v = h.side * valueAt(h, p);
  return h.boundary === "solid" ? v >= 0 : v > 0;
}

/**
 * The same test as four whole numbers, for checking thousands of points quickly: P is inside when
 * a·x + b·y + c ≥ least. On whole-number points, "more than 0" is the same as "at least 1".
 */
export interface FastPlane {
  a: number;
  b: number;
  c: number;
  least: 0 | 1;
}
export const fastPlane = ({ stake: [sx, sy], dir, side, boundary }: HalfPlane): FastPlane => ({
  a: -side * dir.rise + 0,
  b: side * dir.run + 0,
  c: side * (dir.rise * sx - dir.run * sy) + 0,
  least: boundary === "solid" ? 0 : 1,
});

export const satisfiesAll = (planes: readonly HalfPlane[], p: LatticePoint): boolean =>
  planes.every((h) => satisfies(h, p));

export const isVertical = (h: Pick<HalfPlane, "dir">): boolean => h.dir.run === 0;

// ---------- Words and symbols ----------

export type InequalitySign = "<" | ">" | "<=" | ">=";
const SYMBOL_TEX: Record<InequalitySign, string> = { "<": "<", ">": ">", "<=": "\\le", ">=": "\\ge" };
const FLIP: Record<InequalitySign, InequalitySign> = { "<": ">", ">": "<", "<=": ">=", ">=": "<=" };

/** The sign between y (or x, for a vertical line) and the rest. */
export function relationOf(h: HalfPlane): InequalitySign {
  // Left of a vertical line means smaller x, but above a slanted one means bigger y.
  const more = isVertical(h) ? h.side < 0 : h.side > 0;
  return `${more ? ">" : "<"}${h.boundary === "solid" ? "=" : ""}` as InequalitySign;
}

export const describeSide = (h: Pick<HalfPlane, "dir" | "side">): "above" | "below" | "left" | "right" =>
  isVertical(h) ? (h.side > 0 ? "left" : "right") : h.side > 0 ? "above" : "below";

const fracTex = (r: Rat) => (r.d === 1 ? `${r.n}` : `${r.n < 0 ? "-" : ""}\\tfrac{${Math.abs(r.n)}}{${r.d}}`);
const fracText = (r: Rat) => (r.d === 1 ? `${r.n}` : `${r.n}/${r.d}`);

/** "2x + 4", "-x", "4". `gap` goes between a fraction and x. */
function sideOf(h: Pick<HalfPlane, "stake" | "dir">, frac: (r: Rat) => string, gap: string): string {
  const line = lineThrough(h.stake, h.dir);
  if (line.kind === "vertical") return frac(line.x);
  const { slope: m, intercept: b } = line;
  if (m.n === 0) return frac(b);
  const mx = m.d === 1 && Math.abs(m.n) === 1 ? (m.n < 0 ? "-x" : "x") : `${frac(m)}${m.d === 1 ? "" : gap}x`;
  return b.n === 0 ? mx : `${mx} ${b.n < 0 ? "-" : "+"} ${frac(rat(Math.abs(b.n), b.d))}`;
}

/** "y > \tfrac{3}{2}x + 4", "x < 3" or "y \ge -2". */
export const toInequalityTex = (h: HalfPlane): string =>
  `${isVertical(h) ? "x" : "y"} ${SYMBOL_TEX[relationOf(h)]} ${sideOf(h, fracTex, "")}`;

/** The same as plain text, for screen readers and logs: "y > 3/2 x + 4". */
export const toInequalityText = (h: HalfPlane): string =>
  `${isVertical(h) ? "x" : "y"} ${relationOf(h)} ${sideOf(h, fracText, " ")}`;

/** "y - 1 > \tfrac{3}{2}(x + 2)", straight from the stake and the slope. A vertical line has no slope: "x < 3". */
export function toPointSlopeTex(h: HalfPlane): string {
  if (isVertical(h)) return toInequalityTex(h);
  const minus = (letter: string, n: number) => (n === 0 ? letter : `${letter} ${n < 0 ? "+" : "-"} ${Math.abs(n)}`);
  const [x, y] = h.stake;
  const m = rat(h.dir.rise, h.dir.run);
  const left = `${minus("y", y)} ${SYMBOL_TEX[relationOf(h)]}`;
  if (m.n === 0) return `${left} 0`;
  const slope = m.d === 1 && Math.abs(m.n) === 1 ? (m.n < 0 ? "-" : "") : fracTex(m);
  return `${left} ${slope}${x === 0 ? "x" : `(${minus("x", x)})`}`;
}

/** One or two half-planes as one line: "x - 3 \le y \le x + 3" for a band, otherwise joined by "and". */
export function toSystemTex(planes: readonly HalfPlane[]): string {
  const band = bandOf(planes);
  if (!band) return planes.map(toInequalityTex).join("\\;\\text{ and }\\;");
  const [low, high] = band;
  const letter = isVertical(low) ? "x" : "y";
  return `${sideOf(low, fracTex, "")} ${SYMBOL_TEX[FLIP[relationOf(low)]]} ${letter} ${SYMBOL_TEX[relationOf(high)]} ${sideOf(high, fracTex, "")}`;
}
export function toSystemText(planes: readonly HalfPlane[]): string {
  const band = bandOf(planes);
  if (!band) return planes.map(toInequalityText).join(" and ");
  const [low, high] = band;
  const letter = isVertical(low) ? "x" : "y";
  return `${sideOf(low, fracText, " ")} ${FLIP[relationOf(low)]} ${letter} ${relationOf(high)} ${sideOf(high, fracText, " ")}`;
}

/** Two parallel half-planes facing each other, lower one first. Null if they aren't a band. */
function bandOf(planes: readonly HalfPlane[]): [low: HalfPlane, high: HalfPlane] | null {
  if (planes.length !== 2 || cross(planes[0].dir, planes[1].dir) !== 0) return null;
  const low = planes.find((h) => relationOf(h).startsWith(">"));
  const high = planes.find((h) => relationOf(h).startsWith("<"));
  return low && high && satisfies(low, high.stake) && satisfies(high, low.stake) ? [low, high] : null;
}

// ---------- Trying a point ----------

const holds = (a: Rat, rel: InequalitySign, b: Rat): boolean => {
  const d = a.n * b.d - b.n * a.d;
  return rel === "<" ? d < 0 : rel === ">" ? d > 0 : rel === "<=" ? d <= 0 : d >= 0;
};

export interface PointTest {
  inside: boolean;
  onBoundary: boolean;
  /** "7 > 3/2*2 + 4", then "7 > 7". The first is left out when there's nothing to work out. */
  steps: string[];
  tex: string[];
  /** All of it on one line: "7 > 3/2*2 + 4 -> 7 > 7 -> false". */
  text: string;
}

/** Put a point's coordinates into the inequality and work it out, one step at a time. */
export function testPoint(h: HalfPlane, [px, py]: LatticePoint): PointTest {
  const rel = relationOf(h);
  const line = lineThrough(h.stake, h.dir);
  const left = rat(line.kind === "vertical" ? px : py);
  const right = line.kind === "vertical" ? line.x : add(mul(line.slope, rat(px)), line.intercept);
  const inside = holds(left, rel, right);

  const write = (frac: (r: Rat) => string, times: string, sign: string): string[] => {
    const last = `${frac(left)} ${sign} ${frac(right)}`;
    if (line.kind === "vertical" || line.slope.n === 0) return [last];
    const { slope: m, intercept: b } = line;
    const x = px < 0 ? `(${px})` : `${px}`;
    const product =
      m.d === 1 && Math.abs(m.n) === 1 ? (m.n < 0 ? `-${px < 0 ? x : `(${px})`}` : `${px}`) : `${frac(m)}${times}${x}`;
    const rest = b.n === 0 ? "" : ` ${b.n < 0 ? "-" : "+"} ${frac(b.n < 0 ? neg(b) : b)}`;
    const first = `${frac(left)} ${sign} ${product}${rest}`;
    return first === last ? [last] : [first, last];
  };
  const steps = write(fracText, "*", rel);
  return {
    inside,
    onBoundary: onBoundary(h, [px, py]),
    steps,
    tex: write(fracTex, " \\cdot ", SYMBOL_TEX[rel]),
    text: [...steps, String(inside)].join(" -> "),
  };
}
