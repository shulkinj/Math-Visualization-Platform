import { BOARD } from "../../components/tiles";
import {
  displayValue,
  findRectangles,
  L,
  parseExamples,
  X_TILES,
  type Counts,
  type Len,
  type TileLevel,
} from "../../core/tiles";

/** Explore mode's example collections. Two of them can't be made into a rectangle. */
export const EXPLORE_EXAMPLES = [
  "x^2+3x+2",
  "x^2+4x+3",
  "x^2+5x+4",
  "x^2+5x+6",
  "x^2+4x+4",
  "x^2+6x+8",
  "x^2+6x+9",
  "x^2+7x+10",
  "x^2+7x+12",
  "x^2+8x+12",
  "x^2+4x+5",
  "x^2+2x+3",
  "2x^2+5x+2",
  "2x^2+7x+3",
  "2x^2+6x+4",
  "3x+6",
  "4x+8",
];

/** Multiply mode's example frames. */
export const MULTIPLY_EXAMPLES = [
  "(x+1)(x+4)",
  "(x+2)(x+3)",
  "(x+1)(x+1)",
  "(x+2)(x+2)",
  "(x+3)(x+3)",
  "(x+4)(x+4)",
  "x(x+3)",
  "2(x+3)",
  "(x+2)(x+4)",
  "(2x+1)(x+2)",
  "(2x+1)(x+3)",
  "(2x+3)(x+1)",
  "(2x+1)(2x+1)",
];

/** Explore settings for a pool of tiles. */
export interface PoolExample {
  src: string;
  label: string;
  a: number;
  b: number;
  c: number;
}

/** Multiply settings: the first side is pa·x + p, the second qa·x + q. */
export interface FrameExample {
  src: string;
  label: string;
  pa: number;
  p: number;
  qa: number;
  q: number;
}

/** What the controls allow. Typed-in examples have to stay inside these too. */
export const LIMITS = { a: 2, b: 12, c: 16, pa: 2, p: 4, qa: 2, q: 4 } as const;

/** Plain text for a dropdown, where TeX can't go: "x² + 5x + 6", "(2x + 1)(x + 2)". */
export const plain = (tex: string) =>
  tex
    .replace(/\^2/g, "²")
    .replace(/\\cdot/g, "·")
    .replace(/\s+/g, "")
    .replace(/\+/g, " + ");

export const poolLabel = (a: number, b: number, c: number) => {
  const terms = [a && `${a === 1 ? "" : a}x²`, b && `${b === 1 ? "" : b}x`, c && `${c}`].filter(Boolean);
  return terms.join(" + ") || "0";
};

const sideOf = (x: number, c: number): Len => L.len({ x, "1": c });

export const frameLabel = (f: Pick<FrameExample, "pa" | "p" | "qa" | "q">) =>
  plain(L.productTex(sideOf(f.pa, f.p), sideOf(f.qa, f.q), X_TILES.basis));

/** Why a frame can't be used on the board, or null if it can. */
export function frameProblem(w: Len, h: Len): string | null {
  const dw = displayValue(X_TILES, w);
  const dh = displayValue(X_TILES, h);
  if (!dw || !dh) return "a side can't be 0";
  if (Math.max(dw, dh) > BOARD.build.w || Math.min(dw, dh) > BOARD.build.h) return "it's too big for the board";
  return null;
}

/** Lays a frame out so it fits: the longer side across if it's too tall standing up. */
export function orientFrame(w: Len, h: Len): { w: Len; h: Len } {
  return displayValue(X_TILES, h) > BOARD.build.h ? { w: h, h: w } : { w, h };
}

export interface ReadExamples {
  pools: PoolExample[];
  frames: FrameExample[];
  /** Examples that couldn't be used, and why. */
  problems: { src: string; error: string }[];
}

/** Reads a list of typed-in examples (semicolons, commas or new lines between them). */
export function readExamples(src: string): ReadExamples {
  const out: ReadExamples = { pools: [], frames: [], problems: [] };
  for (const r of parseExamples(src)) {
    if (!r.ok) {
      out.problems.push({ src: r.src, error: r.error });
    } else if (r.kind === "poly") {
      const { x2: a = 0, x: b = 0, "1": c = 0 } = r.counts;
      if (a > LIMITS.a || b > LIMITS.b || c > LIMITS.c)
        out.problems.push({ src: r.src, error: `use at most ${LIMITS.a} x², ${LIMITS.b} x and ${LIMITS.c} 1-tiles` });
      else out.pools.push({ src: r.src, label: poolLabel(a, b, c), a, b, c });
    } else {
      const f = { pa: r.w.x ?? 0, p: r.w["1"] ?? 0, qa: r.h.x ?? 0, q: r.h["1"] ?? 0 };
      const problem =
        f.pa > LIMITS.pa || f.qa > LIMITS.qa || f.p > LIMITS.p || f.q > LIMITS.q
          ? `each side can have at most ${LIMITS.pa} x's and ${LIMITS.p} 1s`
          : frameProblem(r.w, r.h);
      if (problem) out.problems.push({ src: r.src, error: problem });
      else out.frames.push({ src: r.src, label: frameLabel(f), ...f });
    }
  }
  return out;
}

export const BUILT_IN = readExamples([...EXPLORE_EXAMPLES, ...MULTIPLY_EXAMPLES].join(";"));

/** A challenge level made from a teacher's example: its answer comes from the search, and its note gives nothing away. */
export function levelFrom(pool: Counts): TileLevel {
  const all = findRectangles(pool, X_TILES, Math.max(6, ...Object.values(pool)));
  const thin = (l: Len) => L.equal(l, L.len({ "1": 1 }));
  return {
    counts: pool,
    answer: all.find((r) => !thin(r.w) && !thin(r.h)) ?? all[0] ?? null,
    note: "Make one rectangle using every tile.",
  };
}
