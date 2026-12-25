/** Exact straight lines through a point, chosen by rise and run. */
import { joinTerms, terms } from "./poly";
import { mul, rat, ratTex, sub, type Rat } from "./rational";

export type LatticePoint = readonly [x: number, y: number];

/** Whole-number rise over run. A run of 0 means straight up and down. */
export interface Direction {
  readonly rise: number;
  readonly run: number;
}

export type Line =
  | { readonly kind: "slope"; readonly slope: Rat; readonly intercept: Rat }
  | { readonly kind: "vertical"; readonly x: Rat };

export function lineThrough([x, y]: LatticePoint, { rise, run }: Direction): Line {
  if (run === 0) {
    if (rise === 0) throw new RangeError("A line needs a direction");
    return { kind: "vertical", x: rat(x) };
  }
  const slope = rat(rise, run);
  return { kind: "slope", slope, intercept: sub(rat(y), mul(slope, rat(x))) };
}

/** Is `p` on the line through `base`? Whole numbers only, so there is no rounding. */
export const isOnLine = (base: LatticePoint, { rise, run }: Direction, p: LatticePoint): boolean =>
  (p[0] - base[0]) * rise === (p[1] - base[1]) * run;

/** "y = \frac{3}{2}x + 5", "y = -x", "y = 4" or "x = -3". */
export const lineTex = (line: Line): string =>
  line.kind === "vertical"
    ? `x = ${ratTex(line.x)}`
    : `y = ${joinTerms(terms([line.intercept, line.slope]), true, "x")}`;

/** "undefined" for a vertical line, otherwise the slope in lowest terms. */
export const slopeTex = (line: Line): string => (line.kind === "vertical" ? "\\text{undefined}" : ratTex(line.slope));

const plainRat = (r: Rat) => (r.d === 1 ? `${r.n}` : `${r.n}/${r.d}`);

/** The equation as plain text, for screen readers and exports: "y = 3/2 x + 5". */
export function lineText(line: Line): string {
  if (line.kind === "vertical") return `x = ${plainRat(line.x)}`;
  const { slope: m, intercept: b } = line;
  if (m.n === 0) return `y = ${plainRat(b)}`;
  const mx = m.d === 1 && Math.abs(m.n) === 1 ? (m.n < 0 ? "-x" : "x") : `${plainRat(m)}${m.d === 1 ? "" : " "}x`;
  if (b.n === 0) return `y = ${mx}`;
  return `y = ${mx} ${b.n < 0 ? "-" : "+"} ${plainRat({ n: Math.abs(b.n), d: b.d })}`;
}
