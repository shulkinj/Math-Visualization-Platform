/**
 * Numbers, moves and discoveries for "Ways Back", with no React.
 *
 * Numbers are signed fractions kept as written (2/4 stays 2/4), because students see and flip
 * the written form. The sign lives on the top; the bottom is always positive.
 */

export interface Num {
  n: number;
  d: number;
}

export type Tab = "add" | "multiply" | "flip";

/** The biggest top and bottom we accept, so every piece stays big enough to see. */
export const MAX_PART = 6;
/** Copies and parts offered when multiplying. */
export const MAX_COPIES = 6;

export const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));
export const val = (x: Num) => x.n / x.d;
export const same = (x: Num, y: Num) => x.n * y.d === y.n * x.d;
export const lowest = (x: Num): Num => {
  const g = gcd(x.n, x.d) || 1;
  return { n: x.n / g, d: x.d / g };
};
export const isZero = (x: Num) => x.n === 0;

/* ---------------------------------------------------------------- the two flips */

/** The number the same distance on the other side of 0. (Avoids -0.) */
export const opposite = (x: Num): Num => ({ n: x.n === 0 ? 0 : -x.n, d: x.d });
/** Top and bottom trade places; the sign stays. Zero has no reciprocal. */
export const reciprocal = (x: Num): Num | null => (x.n === 0 ? null : { n: x.n < 0 ? -x.d : x.d, d: Math.abs(x.n) });

/* ---------------------------------------------------------------- the two kinds of move */

/** A jump of `units` pieces, each as big as the pieces x is made of. */
export const addJump = (x: Num, units: number): Num => ({ n: x.n + units, d: x.d });

/** Make copies, share into equal parts and keep one, and maybe turn over to the other side of 0. */
export interface Stretch {
  copies: number;
  parts: number;
  turn: boolean;
}
export const stretchNum = (m: Stretch): Num => ({ n: m.turn ? -m.copies : m.copies, d: m.parts });
export const applyStretch = (x: Num, m: Stretch): Num => {
  const n = x.n * m.copies * (m.turn ? -1 : 1);
  return { n: n === 0 ? 0 : n, d: x.d * m.parts };
};
export const ONE: Num = { n: 1, d: 1 };

/* ---------------------------------------------------------------- writing numbers */

export const numTex = (x: Num, color?: string) => {
  const abs = x.d === 1 ? `${Math.abs(x.n)}` : `\\frac{${Math.abs(x.n)}}{${x.d}}`;
  const t = x.n < 0 ? `-${abs}` : abs;
  return color ? `{\\color{${color}}${t}}` : t;
};
/** For use after + or ×: negatives get brackets. */
export const termTex = (x: Num, color?: string) => {
  const t = x.n < 0 ? `\\left(${numTex(x)}\\right)` : numTex(x);
  return color ? `{\\color{${color}}${t}}` : t;
};
export const numText = (x: Num) => `${x.n < 0 ? "−" : ""}${Math.abs(x.n)}${x.d === 1 ? "" : `/${x.d}`}`;

const PIECE = ["", "whole", "half", "third", "quarter", "fifth", "sixth"];
/** "2 thirds", "1 step", "3 halves" */
export function pieces(count: number, d: number): string {
  if (d === 1) return `${count} ${count === 1 ? "step" : "steps"}`;
  return `${count} ${count === 1 ? PIECE[d] : d === 2 ? "halves" : `${PIECE[d]}s`}`;
}

/* ---------------------------------------------------------------- parsing */

export type ParseNum = { ok: true; num: Num } | { ok: false; error: string };

/** Reads "3", "-4", "2/3", "−3/2". */
export function parseNum(src: string): ParseNum {
  const m = /^\s*([-−–+]?)\s*(\d+)\s*(?:\/\s*(\d+))?\s*$/.exec(src);
  if (!m) return { ok: false, error: "write a number like 3, -4 or 2/3" };
  const n = Number(m[2]);
  const d = m[3] === undefined ? 1 : Number(m[3]);
  if (d === 0) return { ok: false, error: "the bottom of a fraction can't be 0" };
  if (n > MAX_PART || d > MAX_PART) return { ok: false, error: `use numbers up to ${MAX_PART} on the top and bottom` };
  return { ok: true, num: { n: n === 0 ? 0 : m[1] && m[1] !== "+" ? -n : n, d } };
}

/** Reads a teacher's list, "3, -4, 2/3". Skips repeats and anything unreadable; falls back if nothing is left. */
export function parseList(src: string, fallback: string): Num[] {
  const read = (s: string) =>
    s
      .split(/[,;]/)
      .map(parseNum)
      .flatMap((r) => (r.ok ? [r.num] : []))
      .filter((x, i, all) => all.findIndex((y) => y.n === x.n && y.d === x.d) === i);
  const list = read(src);
  return list.length ? list : read(fallback);
}

/** The closest fraction we can write with small tops and bottoms, for dragging along the line. */
export function nearest(v: number): Num {
  let best: Num = { n: 0, d: 1 };
  for (let d = 1; d <= MAX_PART; d++)
    for (let n = -MAX_PART; n <= MAX_PART; n++)
      if (gcd(n, d) === 1 && Math.abs(n / d - v) < Math.abs(val(best) - v) - 1e-9) best = { n, d };
  return best;
}

/* ---------------------------------------------------------------- what part of the line to show */

/** A window on the number line that holds all these values and both homes, with room at the edges. */
export function windowFor(values: number[], min = 3): [number, number] {
  const hi = Math.max(min, ...values.map(Math.ceil));
  const lo = Math.min(0, ...values.map((v) => Math.floor(v)));
  // Room to the left even with no negatives: there's always something on the other side of 0.
  return [Math.min(lo, -1) - 0.6, hi + 0.6];
}

/* ---------------------------------------------------------------- feedback: say what happened, never "wrong" */

/** What to say after a jump lands, as TexText. */
export function jumpNote(x: Num, units: number): string {
  const land = addJump(x, units);
  if (isZero(land)) return "Home! That jump undid the first one exactly.";
  const left = Math.abs(land.n);
  if (Math.sign(units) === Math.sign(x.n)) return "That went further away from home. What would turn you around?";
  if (Math.sign(land.n) === Math.sign(x.n))
    return `You landed at $${numTex(land)}$. Right direction, and still ${pieces(left, x.d)} away from home.`;
  return `You landed at $${numTex(land)}$. You went past home by ${pieces(left, x.d)}.`;
}

/** What to say after a stretch lands, as TexText. */
export function stretchNote(x: Num, m: Stretch): string {
  const land = applyStretch(x, m);
  if (isZero(x)) return "Still at 0. Copies of nothing are nothing, and so are pieces of nothing.";
  if (same(land, ONE)) return "Home! That undid the stretch exactly.";
  const t = `$${numTex(lowest(land))}$`;
  if (land.n < 0) return `You landed at ${t}, on the other side of 0. Home is at 1.`;
  if (m.copies === m.parts && !m.turn)
    return `Back where you started: ${m.copies} copies shared ${m.parts} ways changes nothing.`;
  if (val(land) > 1) return `You landed at ${t}. That's bigger than 1. What would make it smaller?`;
  return `You landed at ${t}. That's smaller than 1. What would make it bigger?`;
}

/** A nudge that points at the picture and leaves the thinking to the student. */
export function nudge(tab: Tab, x: Num): string {
  if (tab === "add") {
    if (isZero(x)) return "You're already home. What jump leaves you where you are?";
    return `Count the hops from 0 to $${numTex(x)}$. Now imagine walking back over the same hops.`;
  }
  if (isZero(x)) return "Try a few. Does anything move it?";
  const top = Math.abs(x.n);
  const side = x.n < 0 ? " And you're on the other side of 0, so you'll have to turn over at some point." : "";
  if (x.d === 1)
    return `The bar is ${top} wholes long, and home is just 1 whole. How many equal parts would you share it into?${side}`;
  if (top === 1) return `The bar is one piece, and it takes ${x.d} of those to fill 1 whole. How many copies?${side}`;
  return `The bar is ${pieces(top, x.d)}. First try to get just one ${PIECE[x.d]}. Then ask how many of those fill 1 whole.${side}`;
}

/* ---------------------------------------------------------------- wonderings */

export type WonderId =
  | "add-any"
  | "add-left"
  | "add-parts"
  | "mul-any"
  | "mul-small"
  | "mul-jump"
  | "mul-zero"
  | "flip-twice"
  | "flip-still"
  | "flip-tiny"
  | "flip-loop"
  | "flip-zero";

export interface Wonder {
  id: WonderId;
  tab: Tab;
  question: string;
}

export const WONDERS: Wonder[] = [
  { id: "add-left", tab: "add", question: "What if you start on the left side of 0?" },
  { id: "add-parts", tab: "add", question: "Does it still work with pieces of a whole?" },
  { id: "add-any", tab: "add", question: "Can one jump always get you home, wherever you start?" },
  { id: "mul-small", tab: "multiply", question: "What if you start between 0 and 1?" },
  { id: "mul-jump", tab: "multiply", question: "A minus sign gets you back to 0. Does it get you back to 1?" },
  { id: "mul-zero", tab: "multiply", question: "Can anything bring 0 back to 1?" },
  { id: "mul-any", tab: "multiply", question: "What do the number and its way back have in common?" },
  { id: "flip-twice", tab: "flip", question: "What happens if you do the same flip twice?" },
  { id: "flip-still", tab: "flip", question: "Is there a number that a flip doesn't move?" },
  { id: "flip-tiny", tab: "flip", question: "Where do tiny numbers like 1/5 go?" },
  { id: "flip-loop", tab: "flip", question: "Using both flips, how many different numbers can you visit?" },
  { id: "flip-zero", tab: "flip", question: "What happens to 0?" },
];

/** Notes students have earned: what they saw, in their own example's numbers (TexText). */
export type Found = Partial<Record<WonderId, string>>;

const distinct = (list: Num[]) => list.filter((x, i) => list.findIndex((y) => same(x, y)) === i);

/** Discoveries after getting home from x by adding. `homes` is every start solved so far, x included. */
export function addDiscoveries(x: Num, homes: Num[]): Found {
  const out: Found = {};
  if (x.n < 0) out["add-left"] = `From $${numTex(x)}$ you jumped right, by $${numTex(opposite(x))}$.`;
  if (x.d > 1 && !isZero(x)) out["add-parts"] = `Yes: $${numTex(x)} + ${termTex(opposite(x))} = 0$.`;
  if (distinct(homes).length >= 3)
    out["add-any"] = "It has worked every time so far: the same distance, the other way. Could it ever fail?";
  return out;
}

/** Discoveries after a stretch. `homes` is every start solved so far; `zeroTries` counts tries from 0. */
export function stretchDiscoveries(x: Num, m: Stretch, homes: Num[], zeroTries: number): Found {
  const out: Found = {};
  const by = stretchNum(m);
  const land = applyStretch(x, m);
  if (isZero(x)) {
    if (zeroTries >= 3) out["mul-zero"] = "You tried, and 0 never moved. Stretching nothing gives nothing.";
    return out;
  }
  if (same(land, ONE)) {
    if (Math.abs(val(x)) < 1)
      out["mul-small"] = `From $${numTex(x)}$ you had to grow: the way back was $${numTex(by)}$, bigger than 1.`;
    if (distinct(homes).length >= 3) out["mul-any"] = "Every time, the top and the bottom traded places.";
  } else if (same(by, opposite(x)) || (m.turn && x.n > 0))
    out["mul-jump"] =
      `No: $${numTex(x)} \\times ${termTex(by)} = ${numTex(lowest(land))}$. The minus sign only changed sides.`;
  return out;
}

export type Flip = "opposite" | "reciprocal";
export interface FlipStep {
  /** The flip that led here, or null for the starting number. */
  by: Flip | null;
  at: Num;
}

/** Discoveries from the flips played since the last starting number. */
export function flipDiscoveries(path: FlipStep[]): Found {
  const out: Found = {};
  const last = path[path.length - 1];
  const prev = path[path.length - 2];
  if (!prev || !last.by) return out;
  if (same(last.at, prev.at))
    out["flip-still"] =
      last.by === "opposite"
        ? "$0$ stays put when you flip it across 0."
        : `$${numTex(last.at)}$ turned over is still $${numTex(last.at)}$.`;
  if (last.by === prev.by && !same(last.at, prev.at))
    out["flip-twice"] = `You came back to $${numTex(last.at)}$. Each flip undoes itself.`;
  if (last.by === "reciprocal" && Math.abs(val(prev.at)) <= 0.25)
    out["flip-tiny"] = `$${numTex(prev.at)}$ went all the way out to $${numTex(last.at)}$. Smaller goes further!`;
  const places = distinct(path.map((s) => s.at));
  // Back somewhere after seeing all four: there is nowhere new to go.
  if (places.length === 4 && path.length > 4)
    out["flip-loop"] = `Only 4: $${places.map((p) => numTex(p)).join(",\\ ")}$. Then you go around again.`;
  return out;
}
/** What flipping 0 top to bottom shows. */
export const ZERO_FOUND: Found = {
  "flip-zero": "$\\frac{0}{1}$ would turn into $\\frac{1}{0}$, and no number times 0 makes 1. It has nowhere to land.",
};
