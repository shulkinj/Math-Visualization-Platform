import { abs, add, div, fromDecimal, isOne, isZero, mul, rat, ratTex, sign, ZERO, type Rat } from "./rational";

// ---------- Data model ----------
//
// An equation is two lists of items. An item is a term (3x, -5) or a group,
// one level deep: factor · (terms…). Ids are stable across moves, so the view
// can animate each piece to its new place.

export type Kind = "x" | "c";
export interface Term {
  type: "term";
  id: string;
  kind: Kind;
  coef: Rat;
}
export interface Group {
  type: "group";
  id: string;
  factor: Rat;
  terms: Term[];
}
export type Item = Term | Group;
export type Side = "left" | "right";
export interface Equation {
  left: Item[];
  right: Item[];
}

let counter = 0;
export const newId = () => `n${++counter}`;
export const otherSide = (s: Side): Side => (s === "left" ? "right" : "left");
export const term = (kind: Kind, coef: Rat, id = newId()): Term => ({ type: "term", id, kind, coef });
export const itemSign = (i: Item) => sign(i.type === "term" ? i.coef : i.factor);

// ---------- TeX ----------

/** The term without its sign: 3x, x, \frac{2x}{3}, 5. */
export function bodyTex(kind: Kind, a: Rat): string {
  if (kind === "c") return ratTex(a);
  if (a.d === 1) return a.n === 1 ? "x" : `${a.n}x`;
  return `\\frac{${a.n === 1 ? "" : a.n}x}{${a.d}}`;
}

/** The number in front of parentheses, without its sign ("" for 1). */
export const factorTex = (a: Rat) => (isOne(a) ? "" : ratTex(a));

function sideTexWith(items: Item[], unit: (t: Term) => string): string {
  if (items.length === 0) return "0";
  const parts: string[] = [];
  const push = (s: number, body: string, first: boolean) =>
    parts.push(first ? (s < 0 ? `-${body}` : body) : `${s < 0 ? "-" : "+"} ${body}`);
  items.forEach((it, i) => {
    if (it.type === "term") push(sign(it.coef), unit(it), i === 0);
    else {
      const inner = sideTexWith(it.terms, unit);
      push(sign(it.factor), `${factorTex(abs(it.factor))}\\left(${inner}\\right)`, i === 0);
    }
  });
  return parts.join(" ");
}

export const sideTex = (items: Item[]) => sideTexWith(items, (t) => bodyTex(t.kind, abs(t.coef)));
export const equationTex = (eq: Equation) => `${sideTex(eq.left)} = ${sideTex(eq.right)}`;

/** The item with a leading sign, for captions: +5, -2x, +2\left(x+3\right). */
export const signedTex = (i: Item) => {
  const t = sideTex([i]);
  return t.startsWith("-") ? t : `+${t}`;
};
/** The item without its sign. */
export const unsignedTex = (i: Item) =>
  sideTex([i.type === "term" ? { ...i, coef: abs(i.coef) } : { ...i, factor: abs(i.factor) }]);

/** The equation with x replaced by a highlighted value, for checking a solution. */
export function substitutedTex(eq: Equation, value: Rat, color: string): string {
  const v = `\\left(\\color{${color}}{${ratTex(value)}}\\right)`;
  const unit = (t: Term) => {
    if (t.kind === "c") return ratTex(abs(t.coef));
    const a = abs(t.coef);
    return isOne(a) ? v : `${ratTex(a)} \\cdot ${v}`;
  };
  return `${sideTexWith(eq.left, unit)} = ${sideTexWith(eq.right, unit)}`;
}

export function evalSide(items: Item[], x: Rat): Rat {
  const evalTerm = (t: Term) => (t.kind === "x" ? mul(t.coef, x) : t.coef);
  return items.reduce<Rat>((sum, it) => {
    if (it.type === "term") return add(sum, evalTerm(it));
    return add(
      sum,
      mul(
        it.factor,
        it.terms.reduce<Rat>((s, t) => add(s, evalTerm(t)), ZERO),
      ),
    );
  }, ZERO);
}

// ---------- Status ----------

export type Status =
  | { kind: "solving" }
  | { kind: "solved"; value: Rat; xId: string }
  | { kind: "none"; left: Rat; right: Rat } // e.g. 3 = 5: no solution
  | { kind: "all"; value: Rat }; // e.g. 2 = 2: every x works

const constOnly = (s: Item[]) => s.every((i) => i.type === "term" && i.kind === "c");

export function status(eq: Equation): Status {
  for (const [a, b] of [
    [eq.left, eq.right],
    [eq.right, eq.left],
  ]) {
    const x = a[0];
    if (a.length === 1 && x.type === "term" && x.kind === "x" && isOne(x.coef) && constOnly(b) && b.length <= 1) {
      return { kind: "solved", value: b.length ? (b[0] as Term).coef : ZERO, xId: x.id };
    }
  }
  if (constOnly(eq.left) && constOnly(eq.right) && eq.left.length <= 1 && eq.right.length <= 1) {
    const l = evalSide(eq.left, ZERO);
    const r = evalSide(eq.right, ZERO);
    return l.n === r.n && l.d === r.d ? { kind: "all", value: l } : { kind: "none", left: l, right: r };
  }
  return { kind: "solving" };
}

// ---------- Parser ----------
//
// Accepts linear equations in x with one level of parentheses:
//   3x + 5 = 2x - 7,  2(x + 3) = 14,  x/3 + 2 = 6,  (x + 4)/2 = x - 1,  0.5x = 3

class ParseError extends Error {}

type Tok = { t: "num"; v: Rat } | { t: "x" } | { t: "op"; v: string };

function tokenize(src: string): Tok[] {
  const s = src.replace(/[−–—]/g, "-").replace(/[×·⋅]/g, "*").replace(/÷/g, "/").replace(/X/g, "x");
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    const m = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i));
    if (m) {
      out.push({ t: "num", v: fromDecimal(m[1]) });
      i += m[1].length;
      continue;
    }
    if (ch === "x") out.push({ t: "x" });
    else if ("+-*/()=".includes(ch)) out.push({ t: "op", v: ch });
    else if (ch === "^" || ch === "²") throw new ParseError("Only linear equations for now (no powers of x).");
    else if (/[a-z]/i.test(ch)) throw new ParseError(`Use x as the variable (found "${ch}").`);
    else throw new ParseError(`I don't understand "${ch}".`);
    i++;
  }
  return out;
}

const describe = (t: Tok | undefined) => (!t ? "the end" : t.t === "num" ? "a number" : t.t === "x" ? "x" : `"${t.v}"`);

class Parser {
  toks: Tok[];
  i = 0;
  constructor(toks: Tok[]) {
    this.toks = toks;
  }
  peek(o = 0): Tok | undefined {
    return this.toks[this.i + o];
  }
  isOp(v: string, o = 0) {
    const t = this.peek(o);
    return t?.t === "op" && t.v === v;
  }
  num(): Rat | undefined {
    const t = this.peek();
    return t?.t === "num" ? t.v : undefined;
  }

  side(allowGroups: boolean): Item[] {
    const items: Item[] = [];
    let sgn = 1;
    if (this.isOp("+") || this.isOp("-")) {
      sgn = this.isOp("-") ? -1 : 1;
      this.i++;
    }
    items.push(this.item(sgn, allowGroups));
    while (this.isOp("+") || this.isOp("-")) {
      sgn = this.isOp("-") ? -1 : 1;
      this.i++;
      items.push(this.item(sgn, allowGroups));
    }
    return items;
  }

  item(sgn: number, allowGroups: boolean): Item {
    let coef = rat(sgn);
    let hasNum = false;
    const n = this.num();
    if (n) {
      coef = mul(coef, n);
      hasNum = true;
      this.i++;
      // 1/2x means (1/2)·x
      if (this.isOp("/") && this.peek(1)?.t === "num" && (this.peek(2)?.t === "x" || this.isOp("(", 2))) {
        coef = this.divideBy(coef);
      }
    }
    if (this.isOp("*")) {
      if (!hasNum) throw new ParseError('Put a number before "*".');
      this.i++;
    }

    let result: Item;
    const t = this.peek();
    if (t?.t === "x") {
      this.i++;
      if (this.peek()?.t === "x")
        throw new ParseError("x times x would be x², and only linear equations work for now.");
      result = term("x", coef);
    } else if (this.isOp("(")) {
      if (!allowGroups) throw new ParseError("Only one level of parentheses is supported.");
      this.i++;
      const inner = this.side(false) as Term[];
      if (!this.isOp(")")) throw new ParseError(`Expected ")" but found ${describe(this.peek())}.`);
      this.i++;
      result = { type: "group", id: newId(), factor: coef, terms: inner };
    } else {
      if (!hasNum) throw new ParseError(`Expected a number or x, but found ${describe(t)}.`);
      result = term("c", coef);
    }

    while (this.isOp("/")) {
      const k = this.divideBy(rat(1));
      if (result.type === "term") result = { ...result, coef: mul(result.coef, k) };
      else result = { ...result, factor: mul(result.factor, k) };
    }

    const next = this.peek();
    if (next && (next.t !== "op" || next.v === "(")) {
      throw new ParseError(`Unexpected ${describe(next)}: put + or − between terms.`);
    }
    return result;
  }

  /** Consumes "/ number" and returns coef ÷ number. */
  divideBy(coef: Rat): Rat {
    this.i++; // "/"
    const d = this.num();
    if (!d) throw new ParseError("Divide by a number, like x/3.");
    if (isZero(d)) throw new ParseError("You can't divide by 0.");
    this.i++;
    return div(coef, d);
  }
}

function clean(items: Item[]): Item[] {
  return items.flatMap((it): Item[] => {
    if (it.type === "term") return isZero(it.coef) ? [] : [it];
    const terms = it.terms.filter((t) => !isZero(t.coef));
    return isZero(it.factor) || terms.length === 0 ? [] : [{ ...it, terms }];
  });
}

const countItems = (items: Item[]) => items.reduce((n, i) => n + (i.type === "group" ? i.terms.length + 1 : 1), 0);
const hasX = (items: Item[]) =>
  items.some((i) => (i.type === "term" ? i.kind === "x" : i.terms.some((t) => t.kind === "x")));

export type ParseResult = { ok: true; eq: Equation } | { ok: false; error: string };

export function parseEquation(src: string): ParseResult {
  try {
    const toks = tokenize(src);
    if (toks.length === 0) throw new ParseError("Type an equation, like 2x + 3 = 11.");
    const equals = toks.filter((t) => t.t === "op" && t.v === "=").length;
    if (equals !== 1) throw new ParseError(equals === 0 ? 'An equation needs an "=" sign.' : 'Use just one "=" sign.');
    const p = new Parser(toks);
    const left = clean(p.side(true));
    if (!p.isOp("=")) throw new ParseError(`Unexpected ${describe(p.peek())}.`);
    p.i++;
    const right = clean(p.side(true));
    if (p.i < toks.length) throw new ParseError(`Unexpected ${describe(p.peek())}.`);
    if (!hasX(left) && !hasX(right)) throw new ParseError("There's no x to solve for.");
    if (countItems(left) + countItems(right) > 14)
      throw new ParseError("That's a lot of terms! Try a shorter equation.");
    return { ok: true, eq: { left, right } };
  } catch (e) {
    if (e instanceof ParseError || e instanceof RangeError) return { ok: false, error: e.message };
    throw e;
  }
}

/** Parses a single term such as "5", "-2x" or "1/2", for free-form moves. */
export function parseTerm(src: string): { ok: true; term: Term } | { ok: false; error: string } {
  try {
    const toks = tokenize(src);
    if (toks.length === 0) throw new ParseError("Type a number or x-term, like 5 or 2x.");
    const p = new Parser(toks);
    const items = p.side(false);
    if (p.i < toks.length || items.length !== 1 || items[0].type !== "term") {
      throw new ParseError("Use a single term, like 5, -3 or 2x.");
    }
    return { ok: true, term: items[0] };
  } catch (e) {
    if (e instanceof ParseError || e instanceof RangeError) return { ok: false, error: e.message };
    throw e;
  }
}
