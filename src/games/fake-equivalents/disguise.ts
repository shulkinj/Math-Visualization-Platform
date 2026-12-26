/** Rewriting expressions: true ones that look different, and true ones with one thing tampered with. */
import { shuffle } from "../../core/math";
import {
  add,
  addP,
  div,
  equivalent,
  ExprError,
  fromPoly,
  mul,
  mustParse,
  neg,
  negQ,
  num,
  parseExpr,
  pow,
  q,
  render,
  scaleP,
  sub,
  toPoly,
  variable as letter,
  type Expr,
  type QPoly,
} from "../../core/math/expr";

/** Run a rewrite, or null if it went past the engine's limits on powers and sizes. */
function attempt<T>(f: () => T): T | null {
  try {
    return f();
  } catch (e) {
    if (e instanceof ExprError) return null;
    throw e;
  }
}

// ---------- Too close to the original ----------

const isNum = (e: Expr, s: string) => e.k === "num" && e.s === s;
const keyOf = (e: Expr) => render(e).text;
const byKey = (a: Expr, b: Expr) => (keyOf(a) < keyOf(b) ? -1 : keyOf(a) > keyOf(b) ? 1 : 0);

/**
 * Undoes changes that take no algebra: + 0, − 0, × 1, ÷ 1, ^1, double negatives, and the order and grouping of
 * things that are added or multiplied. It never multiplies out, factors or collects anything.
 */
export function trivialSimplify(e: Expr): Expr {
  switch (e.k) {
    case "num":
    case "var":
      return e;
    case "neg": {
      const a = trivialSimplify(e.a);
      return a.k === "neg" ? a.a : isNum(a, "0") ? a : neg(a);
    }
    case "pow": {
      const a = trivialSimplify(e.a);
      return e.e === 1 ? a : pow(a, e.e);
    }
    case "div": {
      const [a, b] = [trivialSimplify(e.a), trivialSimplify(e.b)];
      return isNum(b, "1") ? a : div(a, b);
    }
    case "add":
    case "sub": {
      const terms: Expr[] = [];
      // A minus in front of a parenthesis stays: taking it away is real algebra.
      const collect = (x: Expr): void => {
        const s = x.k === "add" || x.k === "sub" ? x : trivialSimplify(x);
        if (s.k !== "add" && s.k !== "sub") return void terms.push(s);
        collect(s.a);
        collect(s.k === "add" ? s.b : neg(s.b));
      };
      collect(e);
      const kept = terms.filter((t) => !isNum(t, "0")).sort(byKey);
      return kept.length ? kept.reduce((a, b) => add(a, b)) : num(0);
    }
    case "mul": {
      const factors: Expr[] = [];
      let minus = false;
      const collect = (x: Expr): void => {
        const s = x.k === "mul" ? x : trivialSimplify(x);
        if (s.k === "mul") {
          collect(s.a);
          collect(s.b);
        } else if (s.k === "neg") {
          minus = !minus;
          collect(s.a);
        } else factors.push(s);
      };
      collect(e);
      const kept = factors.filter((f) => !isNum(f, "1")).sort(byKey);
      const product = kept.length ? kept.reduce((a, b) => mul(a, b)) : num(1);
      return minus ? neg(product) : product;
    }
  }
}

/** The same for two expressions that differ only trivially. */
export const lookOf = (e: Expr): string => keyOf(trivialSimplify(e));

// ---------- True, but in disguise ----------

const monomial = (p: QPoly, i: number): QPoly => [...Array.from({ length: i }, () => q(0)), p[i]];

/** `start` plus each of these polynomials' terms, with + or − as needed. */
function plus(start: Expr | null, terms: QPoly[], v: string): Expr {
  let out = start;
  for (const t of terms) {
    const lead = t[t.length - 1];
    if (!lead) continue;
    if (!out) out = fromPoly(t, v);
    else out = lead.n < 0n ? sub(out, fromPoly(scaleP(t, q(-1)), v)) : add(out, fromPoly(t, v));
  }
  return out ?? num(0);
}

const termsOf = (p: QPoly): QPoly[] => p.map((_, i) => monomial(p, i)).filter((t) => t[t.length - 1].n !== 0n).reverse(); // prettier-ignore
const minusP = (a: QPoly, b: QPoly) => addP(a, scaleP(b, q(-1)));

/** Other ways to write the same thing: multiplied out, factored, split up, or with something put in and taken out. */
export function disguises(e: Expr, v: string): Expr[] {
  const p = toPoly(e);
  const x = letter(v);
  const base = fromPoly(p, v);
  const terms = termsOf(p);
  const whole = p.every((c) => c.d === 1n);
  const size = (n: bigint) => (n < 0n ? -n : n);
  const makes: (() => Expr | null)[] = [
    () => base,
    () => (terms.length > 1 ? plus(null, [...terms].reverse(), v) : null),
    // Multiply and divide by the same number.
    ...[2, 3, 4, 5, 10].map((k) => () => div(fromPoly(scaleP(p, q(k)), v), num(k))),
    // Put something in and take it out again.
    ...[x, num(1), num(5), mul(num(2), x), pow(x, 2)].map((t) => () => sub(add(base, t), t)),
    // Factor out −1, or a number that goes into everything.
    () => (terms.length > 1 ? neg(fromPoly(scaleP(p, negQ(q(1))), v)) : null),
    ...[2, 3, 4, 5, 6].map((k) => () => {
      const goes = whole && terms.length > 1 && p.every((c) => c.n % BigInt(k) === 0n);
      return goes ? mul(num(k), fromPoly(scaleP(p, q(1, k)), v)) : null;
    }),
    // Take x out of everything that has one.
    () => (p.length > 2 ? plus(mul(x, fromPoly(p.slice(1), v)), [monomial(p, 0)], v) : null),
  ];
  // Split one term in two: 3x is 2x + x.
  terms.forEach((t, i) => {
    const c = t[t.length - 1];
    if (c.d !== 1n) return;
    for (const j of [1n, 2n]) {
      if (size(c.n) <= j) continue;
      const part = scaleP([...t.slice(0, -1), q(1)], q(c.n < 0n ? -j : j));
      makes.push(() => plus(null, [...terms.slice(0, i), minusP(t, part), part, ...terms.slice(i + 1)], v));
    }
  });
  // Distribute backwards and settle up: 3x − 6 is 3(x + 1) − 9.
  const lead = p[p.length - 1];
  for (const h of [1, -1, 2, 3]) {
    if (p.length === 2 && lead.d === 1n && size(lead.n) > 1n)
      makes.push(() => {
        const group = [q(h), q(1)];
        const front = mul(num(size(lead.n).toString()), fromPoly(group, v));
        return plus(lead.n < 0n ? neg(front) : front, [monomial(minusP(p, scaleP(group, lead)), 0)].filter((m) => m[0]), v); // prettier-ignore
      });
    if (p.length === 3 && lead.n === 1n && lead.d === 1n)
      makes.push(() => {
        const square = pow(fromPoly([q(h), q(1)], v), 2);
        return plus(square, termsOf(minusP(p, toPoly(square))), v);
      });
  }
  return makes.flatMap((make) => {
    const made = attempt(make);
    return made && attempt(() => equivalent(made, e)) ? [made] : [];
  });
}

/** Not disguised enough to count. Whether it's equal is checked separately. */
export const tooClose = (e: Expr, prompt: Expr) => lookOf(e) === lookOf(prompt);

/** Could a student type this in one go? What bots and guarantees use must pass the same door as everyone's. */
export const typable = (e: Expr, variable: string) => parseExpr(render(e).text, { variable }).ok;

/** Disguises that wouldn't be turned away as too close to the prompt, each looking different from the others. */
export function goodDisguises(prompt: Expr, variable: string): Expr[] {
  const seen = new Set([lookOf(prompt)]);
  return disguises(prompt, variable).filter((d) => {
    const look = lookOf(d);
    if (seen.has(look) || !typable(d, variable)) return false;
    seen.add(look);
    return true;
  });
}

// ---------- Tampering ----------

export interface Tamper {
  text: string;
  kind: "sign" | "number" | "term" | "power";
  /** The expression before anyone touched it. */
  was: string;
  /** What happened, for the reveal: "the + used to be a −". */
  say: string;
  /** The way from the top of the tree to what changed ("a" and "b" for left and right). Null if it's gone. */
  path: string | null;
}

type Edit = Pick<Tamper, "kind" | "say" | "path"> & { expr: Expr };

function editsOf(e: Expr): Edit[] {
  const out: Edit[] = [];
  if (e.k === "add" || e.k === "sub") {
    const [is, was] = e.k === "add" ? ["−", "+"] : ["+", "−"];
    out.push({ kind: "sign", expr: { ...e, k: e.k === "add" ? "sub" : "add" }, path: "", say: `the ${is} used to be a ${was}` }); // prettier-ignore
    out.push({ kind: "term", expr: e.a, path: null, say: `“${was} ${render(e.b).text}” went missing` });
  }
  if (e.k === "num" && /^\d+$/.test(e.s)) {
    const n = Number(e.s);
    for (const by of n >= 10 ? [-2, -1, 1, 2] : [-1, 1])
      if (n + by >= 2) out.push({ kind: "number", expr: num(n + by), path: "", say: `the ${n + by} used to be ${n}` });
  }
  if (e.k === "pow" && e.e >= 2) {
    const to = e.e === 2 ? 3 : e.e - 1;
    out.push({ kind: "power", expr: pow(e.a, to), path: "", say: `the power ${to} used to be ${e.e}` });
  }
  const inside = (key: "a" | "b", child: Expr) => {
    for (const x of editsOf(child))
      out.push({ ...x, expr: { ...e, [key]: x.expr } as Expr, path: x.path === null ? null : key + x.path });
  };
  if ("a" in e) inside("a", e.a);
  if ("b" in e) inside("b", e.b);
  return out;
}

/** Every way to change one thing that really makes it a different expression. */
export function tamperings(source: Expr, variable: string): Tamper[] {
  const was = render(source).text;
  const start = mustParse(was, variable);
  return editsOf(start).flatMap(({ expr, ...edit }) => {
    const { text } = render(expr);
    // It has to read back as the same tree, or `path` would point at the wrong symbol.
    const again = parseExpr(text, { variable, rendered: true });
    if (!again.ok || JSON.stringify(again.expr) !== JSON.stringify(expr) || equivalent(again.expr, start)) return [];
    return [{ text, was, ...edit }];
  });
}

/** One of them, at random. Null only if there's nothing to change. */
export const mutate = (ast: Expr, rng: () => number, variable = "x"): Tamper | null =>
  shuffle(rng, tamperings(ast, variable))[0] ?? null;

export function nodeAt(e: Expr, path: string): Expr {
  return [...path].reduce((at, key) => (at as unknown as Record<string, Expr>)[key], e);
}

/** How many single characters differ between two expressions (Levenshtein), spaces aside. */
export function editDistance(a: string, b: string): number {
  const [s, t] = [a.replace(/\s/g, ""), b.replace(/\s/g, "")];
  let row = Array.from({ length: t.length + 1 }, (_, i) => i);
  for (let i = 1; i <= s.length; i++) {
    const next = [i];
    for (let j = 1; j <= t.length; j++)
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (s[i - 1] === t[j - 1] ? 0 : 1));
    row = next;
  }
  return row[t.length];
}

/** A lie closer than this to a card on the table is a near twin: spotting the pair would give it away. */
export const NEAR_TWIN = 2;
const closest = (text: string, cards: string[]) => Math.min(Infinity, ...cards.map((c) => editDistance(text, c)));

/**
 * The planted lie. It takes one true expression that isn't on this table (another group's, or a new disguise) and
 * changes one thing, choosing whatever ends up least like any card on show. A lie much longer than everything
 * else would stand out, so those are used only when nothing else will do.
 */
export function plantLie(
  cards: string[],
  elsewhere: string[],
  prompt: Expr,
  variable: string,
  rng: () => number,
): Tamper {
  const looks = new Set(cards.map((c) => lookOf(mustParse(c, variable))));
  const fresh = (list: Expr[]) => list.filter((e) => !looks.has(lookOf(e)));
  const longest = Math.max(12, ...cards.map((c) => c.length));
  const best = (sources: Expr[]) => {
    const all = shuffle(rng, sources.flatMap((e) => tamperings(e, variable))).map((t) => ({ t, far: closest(t.text, cards) })); // prettier-ignore
    const quiet = all.filter(({ t, far }) => t.text.length <= longest + 2 && far > NEAR_TWIN);
    return (quiet.length ? quiet : all).reduce<(typeof all)[number] | null>((a, b) => (a && a.far >= b.far ? a : b), null); // prettier-ignore
  };
  const theirs = best(fresh(elsewhere.map((t) => mustParse(t, variable))));
  if (theirs && theirs.far > NEAR_TWIN) return theirs.t;
  const own = best(fresh(shuffle(rng, goodDisguises(prompt, variable)).slice(0, 10)));
  const found = own && (!theirs || own.far > theirs.far) ? own : theirs;
  if (found) return found.t;
  // Every disguise is already on the table. One more, made with a number nobody is likely to use.
  const odd = fromPoly(scaleP(toPoly(prompt), q(7)), variable);
  return tamperings(div(odd, num(7)), variable)[0];
}
