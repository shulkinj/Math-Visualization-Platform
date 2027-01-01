/**
 * Fraction puzzles as states and moves, with no React, so it can be tested and
 * searched (for the fewest moves) on its own.
 *
 * A fraction keeps its own top and bottom (3/6 is not silently turned into 1/2):
 * the pieces are what students see and change.
 */

export interface Frac {
  n: number;
  d: number;
}
export type Op = "add" | "sub" | "mul" | "div" | "reduce";
export interface Problem {
  op: Op;
  a: Frac;
  b: Frac | null;
}

/** The finest pieces we'll draw in one whole. */
export const MAX_DEN = 36;
/** The largest number we'll draw (in wholes). */
export const MAX_VALUE = 3;
/** Splits offered: each piece cut into 2 … 6. */
export const SPLITS = [2, 3, 4, 5, 6];

export const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));
export const value = (f: Frac) => f.n / f.d;
export const sameValue = (f: Frac, g: Frac) => f.n * g.d === g.n * f.d;
export const isReduced = (f: Frac) => gcd(f.n, f.d) === 1;
export const lowest = (f: Frac): Frac => {
  const g = gcd(f.n, f.d) || 1;
  return { n: f.n / g, d: f.d / g };
};
/** Every k > 1 that divides n. */
export const divisorsOf = (n: number) =>
  Array.from({ length: Math.max(0, n - 1) }, (_, i) => i + 2).filter((k) => n % k === 0);

/* ---------------------------------------------------------------- TeX */

export const fracTex = (f: Frac, color?: string) => {
  const t = f.d === 1 ? `${f.n}` : `\\frac{${f.n}}{${f.d}}`;
  return color ? `{\\color{${color}}${t}}` : t;
};
/** 7/4 → "1\frac{3}{4}"; whole numbers as plain numbers. */
export const mixedTex = (f: Frac) => {
  const { n, d } = lowest(f);
  const whole = Math.floor(n / d);
  const rest = n % d;
  if (rest === 0) return `${whole}`;
  return whole ? `${whole}\\tfrac{${rest}}{${d}}` : `\\frac{${rest}}{${d}}`;
};
export const OP_TEX: Record<Op, string> = { add: "+", sub: "-", mul: "\\times", div: "\\div", reduce: "" };
const ORDINAL = [
  "",
  "whole",
  "half",
  "third",
  "quarter",
  "fifth",
  "sixth",
  "seventh",
  "eighth",
  "ninth",
  "tenth",
  "eleventh",
  "twelfth",
  "thirteenth",
  "fourteenth",
  "fifteenth",
  "sixteenth",
  "seventeenth",
  "eighteenth",
  "nineteenth",
];
const TENS = ["", "", "twent", "thirt"];
const ONES = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth"];

/** Words for a piece size: 6 → "sixths", 24 → "twenty-fourths", 2 → "halves". */
export function pieceName(d: number, plural = true): string {
  let base: string;
  if (d < 20) base = ORDINAL[d];
  else if (d % 10 === 0) base = `${TENS[d / 10]}ieth`;
  else base = `${TENS[Math.floor(d / 10)]}y-${ONES[d % 10]}`;
  if (!plural) return base;
  if (base === "half") return "halves";
  return `${base}s`;
}

/* ---------------------------------------------------------------- parsing */

export type ParseResult = { ok: true; problem: Problem } | { ok: false; error: string };

const OPERAND = String.raw`(\d+)(?:\s*\/\s*(\d+))?`;
const PATTERN = new RegExp(String.raw`^\s*${OPERAND}\s*(?:([-+*÷])\s*${OPERAND})?\s*$`);

/** Reads "1/2 + 1/3", "3/4 × 2/5", "2 ÷ 1/3" or a single fraction to reduce, like "6/8". */
export function parseProblem(src: string): ParseResult {
  const text = src
    .replace(/[×·xX]/g, "*")
    .replace(/[:]|\bdiv\b|÷/g, "÷")
    .replace(/[−–]/g, "-");
  const m = PATTERN.exec(text);
  if (!m) return { ok: false, error: "write it like 1/2 + 1/3, 2/3 × 3/4, 3/4 ÷ 1/8 or just 6/8" };
  const frac = (n?: string, d?: string): Frac => ({ n: Number(n), d: d === undefined ? 1 : Number(d) });
  const a = frac(m[1], m[2]);
  const sym = m[3];
  const b = sym ? frac(m[4], m[5]) : null;
  const op: Op = !sym ? "reduce" : sym === "+" ? "add" : sym === "-" ? "sub" : sym === "*" ? "mul" : "div";

  // A fraction to simplify can have more pieces: grouping only makes them bigger.
  const maxBottom = op === "reduce" ? 24 : 12;
  for (const f of b ? [a, b] : [a]) {
    if (f.d === 0) return { ok: false, error: "the bottom of a fraction can't be 0" };
    if (f.d > maxBottom)
      return { ok: false, error: `keep bottoms at ${maxBottom} or less so the pieces are big enough to see` };
    if (f.n === 0) return { ok: false, error: "use fractions bigger than 0" };
    if (value(f) > MAX_VALUE) return { ok: false, error: `keep each fraction at ${MAX_VALUE} or less` };
  }
  const problem: Problem = { op, a, b };
  if (op === "reduce" && a.d === 1) return { ok: false, error: "give a fraction to simplify, like 6/8" };
  if (op === "add" && value(a) + value(b!) > MAX_VALUE)
    return { ok: false, error: `keep the answer at ${MAX_VALUE} or less` };
  if (op === "sub" && value(a) <= value(b!))
    return { ok: false, error: "put the bigger fraction first, so the answer is more than 0" };
  if (op === "mul") {
    if (value(a) > 1 || value(b!) > 1) return { ok: false, error: "for multiplying, use fractions of 1 or less" };
    if (a.d * b!.d > MAX_DEN)
      return { ok: false, error: `the bottoms multiply to more than ${MAX_DEN}: try smaller ones` };
  }
  if (op === "div") {
    const q = value(a) / value(b!);
    if (q > 12) return { ok: false, error: "that answer is more than 12: try a bigger second fraction" };
    // Measuring needs a common piece size that we can still draw.
    const common = (a.d * b!.d) / gcd(a.d, b!.d);
    if (common > MAX_DEN) return { ok: false, error: "those pieces get too small to draw: try other bottoms" };
  }
  if (b && op !== "mul" && !canMatch(problem))
    return { ok: false, error: "those pieces can't be split to match here: try bottoms like 2, 3, 4, 6, 8 or 12" };
  return { ok: true, problem };
}

/** Whether both fractions can reach the same size of piece with the splits offered. 1/2 and 1/7 can't: that takes 7. */
function canMatch(p: Problem): boolean {
  const [a, b] = [p.a.d, p.b!.d];
  const shared = (a * b) / gcd(a, b);
  const splits = (by: number) => {
    for (const k of SPLITS) while (by % k === 0) by /= k;
    return by === 1;
  };
  if (shared <= MAX_DEN && splits(shared / a) && splits(shared / b)) return true;
  // Grouping first may still do it, as in 7/14 + 1/2.
  return fewestMoves(p) !== null;
}

export const problemTex = (p: Problem) => (p.b ? `${fracTex(p.a)} ${OP_TEX[p.op]} ${fracTex(p.b)}` : fracTex(p.a));

/* ---------------------------------------------------------------- states and moves */

export type Which = "a" | "b" | "r";

export interface FState {
  a: Frac;
  b: Frac | null;
  /** Multiplying only: whether the second fraction has been laid across the square. */
  across: boolean;
  result: Frac | null;
}

export type Move =
  | { kind: "split"; which: Which; k: number }
  | { kind: "group"; which: Which; k: number }
  /** Add the pieces, take them away, or measure (divide). */
  | { kind: "combine" }
  /** The tempting wrong way to add: tops plus tops over bottoms plus bottoms. */
  | { kind: "naive" }
  /** Multiplying: lay the second fraction across the first. */
  | { kind: "across" }
  /** Multiplying: say what fraction the overlap is. */
  | { kind: "count"; guess: Frac };

export interface Caption {
  /** What happened, as TexText. */
  label: string;
  /** Why it works, as TexText. */
  why?: string;
}

export type MoveResult = { ok: true; state: FState; caption: Caption } | { ok: false; feedback: string };

export const startState = (p: Problem): FState => ({ a: p.a, b: p.b, across: false, result: null });

export function isDone(p: Problem, s: FState): boolean {
  if (p.op === "reduce") return isReduced(s.a);
  return s.result !== null && isReduced(s.result);
}

/** Why pieces can't be split this small, and what to do instead. Null when they can. Never counted as an answer. */
export function splitLimit(p: Problem, s: FState, which: Which, k: number): string | null {
  const f = frac(s, which);
  if (f.d * k <= MAX_DEN) return null;
  const why = `${f.d * k} pieces in one whole would be too small to see, and you don't need pieces that small.`;
  if (p.op === "reduce") return `${why} To simplify, make the pieces bigger: group them.`;
  if (s.b && s.a.d === s.b.d) return `${why} Both fractions have the same size of piece now, so you're ready to go on.`;
  const all = SPLITS.every((n) => f.d * n > MAX_DEN);
  return all
    ? `${why} This isn't the way to go. Press Undo, or group them, and look for a bigger size that both fractions can share.`
    : `${why} Try a smaller split, or look for a size that both fractions can share.`;
}

/** Whether a fraction can still be split or grouped in this state. */
export function canEdit(p: Problem, s: FState, which: Which): boolean {
  if (which === "r") return s.result !== null;
  if (s.result) return false;
  if (which === "b") return p.op !== "reduce" && s.b !== null;
  return true;
}

const frac = (s: FState, which: Which): Frac => (which === "a" ? s.a : which === "b" ? s.b! : s.result!);
const withFrac = (s: FState, which: Which, f: Frac): FState =>
  which === "a" ? { ...s, a: f } : which === "b" ? { ...s, b: f } : { ...s, result: f };

export function applyMove(p: Problem, s: FState, m: Move): MoveResult {
  switch (m.kind) {
    case "split": {
      if (!canEdit(p, s, m.which) || p.op === "mul")
        return { ok: false, feedback: "You can't split those pieces now." };
      const f = frac(s, m.which);
      const g = { n: f.n * m.k, d: f.d * m.k };
      if (g.d > MAX_DEN) return { ok: false, feedback: "Those pieces would be too small to see." };
      return {
        ok: true,
        state: withFrac(s, m.which, g),
        caption: {
          label: `Split each piece into ${m.k}: $${fracTex(f)} = \\frac{${f.n} \\times ${m.k}}{${f.d} \\times ${m.k}} = ${fracTex(g)}$`,
          why: `Every piece becomes ${m.k} smaller ones, so there are ${m.k} times as many pieces in all and ${m.k} times as many shaded. Top and bottom both multiply by ${m.k}, and the shaded amount doesn't change.`,
        },
      };
    }
    case "group": {
      if (!canEdit(p, s, m.which)) return { ok: false, feedback: "You can't group those pieces now." };
      const f = frac(s, m.which);
      if (f.d % m.k !== 0) return { ok: false, feedback: `$${f.d}$ pieces don't split evenly into groups of ${m.k}.` };
      if (f.n % m.k !== 0)
        return {
          ok: false,
          feedback: `Groups of ${m.k} don't fit: the ${f.n} shaded pieces can't fill whole groups of ${m.k}, so one group would be only partly shaded. Try a number that goes into both $${f.n}$ and $${f.d}$.`,
        };
      const g = { n: f.n / m.k, d: f.d / m.k };
      const lowestNow = isReduced(g);
      return {
        ok: true,
        state: withFrac(s, m.which, g),
        caption: {
          label: `Group the pieces in ${m.k}s: $${fracTex(f)} = \\frac{${g.n} \\times \\cancel{${m.k}}}{${g.d} \\times \\cancel{${m.k}}} = ${fracTex(g)}$`,
          why:
            `Every ${m.k} small pieces join into one bigger piece. ${m.k} is a factor of both the top and the bottom, so it cancels and the amount stays the same.` +
            (lowestNow && g.d > 1 ? ` No bigger groups fit now: $${fracTex(g)}$ is in lowest terms.` : ""),
        },
      };
    }
    case "naive": {
      if (p.op !== "add" || !s.b || s.result) return { ok: false, feedback: "That isn't a move here." };
      const wrong = { n: s.a.n + s.b.n, d: s.a.d + s.b.d };
      const smaller = value(wrong) < Math.max(value(s.a), value(s.b));
      const bigger = value(s.a) >= value(s.b) ? s.a : s.b;
      return {
        ok: false,
        feedback: smaller
          ? `That would give $${fracTex(wrong)}$, which is less than $${fracTex(bigger)}$ on its own! Adding more can't give less. The bottom says how big the pieces are, and you can only count pieces of the same size together.`
          : `That would give $${fracTex(wrong)}$. Look at the bars: the bottom says how big the pieces are, and adding pieces doesn't make them a different size. Make the pieces match first.`,
      };
    }
    case "combine": {
      if (!s.b || s.result || (p.op !== "add" && p.op !== "sub" && p.op !== "div"))
        return { ok: false, feedback: "That isn't a move here." };
      if (s.a.d !== s.b.d) {
        const verb =
          p.op === "div"
            ? "measure one with the other"
            : p.op === "add"
              ? "count them together"
              : "take one from the other";
        return {
          ok: false,
          feedback: `The pieces are different sizes (${pieceName(s.a.d)} and ${pieceName(s.b.d)}), so you can't ${verb} yet. Split the pieces until both bars have the same size.`,
        };
      }
      const size = pieceName(s.a.d);
      if (p.op === "add") {
        const r = { n: s.a.n + s.b.n, d: s.a.d };
        return {
          ok: true,
          state: { ...s, result: r },
          caption: {
            label: `Add the pieces: $${fracTex(s.a)} + ${fracTex(s.b)} = ${fracTex(r)}$`,
            why: `The pieces are the same size now, so just count them: ${s.a.n} ${size} and ${s.b.n} more make ${r.n} ${size}. The bottom stays $${r.d}$ because the pieces didn't change size.`,
          },
        };
      }
      if (p.op === "sub") {
        const r = { n: s.a.n - s.b.n, d: s.a.d };
        return {
          ok: true,
          state: { ...s, result: r },
          caption: {
            label: `Take away: $${fracTex(s.a)} - ${fracTex(s.b)} = ${fracTex(r)}$`,
            why: `Same-size pieces: ${s.a.n} ${size}, take away ${s.b.n}, leaves ${r.n} ${size}.`,
          },
        };
      }
      // Divide: how many b's fit in a, counted in the shared pieces.
      const r = { n: s.a.n, d: s.b.n };
      return {
        ok: true,
        state: { ...s, result: r },
        caption: {
          label: `Measure: $${fracTex(s.a)} \\div ${fracTex(s.b)} = ${fracTex(r)}$`,
          why: `How many $${fracTex(s.b)}$ fit in $${fracTex(s.a)}$? Count in ${size}: groups of ${s.b.n} fit into ${s.a.n} pieces $${mixedTex(r)}$ times.`,
        },
      };
    }
    case "across": {
      if (p.op !== "mul" || s.across) return { ok: false, feedback: "That isn't a move here." };
      return {
        ok: true,
        state: { ...s, across: true },
        caption: {
          label: `Take $${fracTex(s.a)}$ of $${fracTex(s.b!)}$`,
          why: `Cut the shaded part into ${s.a.d} equal ${s.a.d === 1 ? "row" : "rows"} and take ${s.a.n}: that's the green. Cut the rest of the square the same way, and every small piece matches.`,
        },
      };
    }
    case "count": {
      if (p.op !== "mul" || !s.across || s.result) return { ok: false, feedback: "That isn't a move here." };
      const a = s.a;
      const b = s.b!;
      const r = { n: a.n * b.n, d: a.d * b.d };
      if (m.guess.n === r.n && m.guess.d === r.d)
        return {
          ok: true,
          state: { ...s, result: r },
          caption: {
            label: `Count the green pieces: $${fracTex(a)} \\times ${fracTex(b)} = ${fracTex(r)}$`,
            why: `The square is cut into ${a.d} × ${b.d} = ${r.d} small pieces, and ${a.n} × ${b.n} = ${r.n} of them are green. That's why you multiply the tops and multiply the bottoms.`,
          },
        };
      if (m.guess.n === r.n)
        return {
          ok: false,
          feedback: `The top is right: ${a.n} × ${b.n} = ${r.n} small pieces are green. But how many small pieces is the whole square cut into? Count the columns and the rows.`,
        };
      if (m.guess.d === r.d)
        return {
          ok: false,
          feedback: `Right bottom: the square has ${r.d} small pieces. Now count the green pieces.`,
        };
      return {
        ok: false,
        feedback: `Count on the picture: how many small pieces make the whole square, and how many of them are green?`,
      };
    }
  }
}

/** Answer choices for the multiply question: the right one and the common mistakes. */
export function countChoices(s: FState, seed = 0): Frac[] {
  const a = s.a;
  const b = s.b!;
  const right = { n: a.n * b.n, d: a.d * b.d };
  const options = [
    right,
    { n: a.n + b.n, d: a.d + b.d },
    { n: a.n * b.n, d: a.d + b.d },
    { n: a.n + b.n, d: a.d * b.d },
  ];
  const seen = new Set<string>();
  const unique = options.filter((f) => {
    const key = `${f.n}/${f.d}`;
    if (seen.has(key) || (f !== right && f.n === right.n && f.d === right.d)) return false;
    seen.add(key);
    return f.n > 0 && f.n <= f.d * 4;
  });
  const three = unique.slice(0, 3);
  const k = seed % three.length;
  return [...three.slice(k), ...three.slice(0, k)];
}

/** Every move worth trying from a state (used for the fewest-moves search). */
export function candidateMoves(p: Problem, s: FState): Move[] {
  const out: Move[] = [];
  for (const which of ["a", "b", "r"] as const) {
    if (!canEdit(p, s, which)) continue;
    const f = frac(s, which);
    for (const k of divisorsOf(gcd(f.n, f.d))) out.push({ kind: "group", which, k });
    if (p.op !== "mul" && which !== "r")
      for (const k of SPLITS) if (f.d * k <= MAX_DEN) out.push({ kind: "split", which, k });
  }
  if (p.op === "mul") {
    if (!s.across) out.push({ kind: "across" });
    else if (!s.result) out.push({ kind: "count", guess: { n: s.a.n * s.b!.n, d: s.a.d * s.b!.d } });
  } else if (p.op !== "reduce" && !s.result) out.push({ kind: "combine" });
  return out;
}

const keyOf = (s: FState) => JSON.stringify(s);

/** The fewest moves from `start` to done, or null if none is found within `maxDepth`. */
export function fewestMoves(p: Problem, start: FState = startState(p), maxDepth = 8): number | null {
  if (isDone(p, start)) return 0;
  let frontier = [start];
  const seen = new Set([keyOf(start)]);
  for (let depth = 1; depth <= maxDepth; depth++) {
    const next: FState[] = [];
    for (const s of frontier)
      for (const m of candidateMoves(p, s)) {
        const r = applyMove(p, s, m);
        if (!r.ok) continue;
        if (isDone(p, r.state)) return depth;
        const k = keyOf(r.state);
        if (!seen.has(k)) {
          seen.add(k);
          next.push(r.state);
        }
      }
    frontier = next;
  }
  return null;
}

/** The value of the answer, reduced (the thing every path should arrive at). */
export function answer(p: Problem): Frac {
  const { a, b } = p;
  switch (p.op) {
    case "reduce":
      return lowest(a);
    case "add":
      return lowest({ n: a.n * b!.d + b!.n * a.d, d: a.d * b!.d });
    case "sub":
      return lowest({ n: a.n * b!.d - b!.n * a.d, d: a.d * b!.d });
    case "mul":
      return lowest({ n: a.n * b!.n, d: a.d * b!.d });
    case "div":
      return lowest({ n: a.n * b!.d, d: a.d * b!.n });
  }
}

/** TeX for a state: the operands as they are now, then the answer if there is one. */
export function stateTex(p: Problem, s: FState, colors: { a: string; b: string; r: string }): string {
  if (p.op === "reduce") return fracTex(s.a, colors.a);
  const left = `${fracTex(s.a, colors.a)} ${OP_TEX[p.op]} ${fracTex(s.b!, colors.b)}`;
  return s.result ? `${left} = ${fracTex(s.result, colors.r)}` : left;
}
