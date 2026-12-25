/**
 * Reads what a student types, such as "3(x - 2)" or "x² − 1/2x". Every step moves forward through the text,
 * so the time grows only with its length, and the length is capped.
 */
import { add, div, mul, neg, num, numberValue, pow, sub, toPoly, variable as letter, type Expr } from "./ast";
import { ExprError, MAX_DEGREE } from "./q";

export const MAX_LENGTH = 40;
const MAX_DEPTH = 6;
const MAX_NUMBER = 1_000_000n;

export type Parsed = { ok: true; expr: Expr } | { ok: false; error: string; at: number | null };

export interface ParseOptions {
  /** The one letter it may use. */
  variable?: string;
  /** For text that `render` wrote, which can be a little longer than what was typed. */
  rendered?: boolean;
}

type Kind = "num" | "var" | "sup" | "+" | "-" | "*" | "/" | "^" | "(" | ")" | "end";
interface Token {
  k: Kind;
  s: string;
  at: number;
}

const SAME: Record<string, Kind> = {
  "+": "+",
  "-": "-",
  "−": "-",
  "–": "-",
  "*": "*",
  "×": "*",
  "·": "*",
  "⋅": "*",
  "∙": "*",
  "/": "/",
  "÷": "/",
  "^": "^",
  "(": "(",
  ")": ")",
};
const SUPERSCRIPTS = "⁰¹²³⁴⁵⁶⁷⁸⁹";

function tokens(src: string, variable: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  const run = (ok: (c: string) => boolean) => {
    const from = i;
    while (i < src.length && ok(src[i])) i++;
    return src.slice(from, i);
  };
  while (i < src.length) {
    const c = src[i];
    const at = i;
    if (/\s/.test(c)) i++;
    else if (/[0-9.]/.test(c)) {
      const s = run((d) => /[0-9.]/.test(d));
      if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) throw new ExprError(`I can't read "${s}" as a number.`, at);
      out.push({ k: "num", s, at });
    } else if (SUPERSCRIPTS.includes(c)) {
      const s = run((d) => SUPERSCRIPTS.includes(d));
      out.push({ k: "sup", s: [...s].map((d) => SUPERSCRIPTS.indexOf(d)).join(""), at });
    } else if (Object.hasOwn(SAME, c)) {
      out.push({ k: SAME[c], s: c, at });
      i++;
    } else if (c.toLowerCase() === variable.toLowerCase()) {
      out.push({ k: "var", s: c, at });
      i++;
    } else if (c === "=") throw new ExprError("Write just the expression, with no equals sign.", at);
    else if (/\p{L}/u.test(c)) throw new ExprError(`The only letter here is ${variable}.`, at);
    else throw new ExprError(`I don't know what "${String.fromCodePoint(src.codePointAt(i)!)}" means here.`, at);
  }
  out.push({ k: "end", s: "", at: src.length });
  return out;
}

/** "007" → "7", ".50" → "0.5" */
function tidyNumber(s: string): string {
  const [whole, part = ""] = s.split(".");
  const w = whole.replace(/^0+(?=\d)/, "") || "0";
  const p = part.replace(/0+$/, "");
  return p ? `${w}.${p}` : w;
}

class Reader {
  private i = 0;
  private depth = 0;
  private readonly list: Token[];
  private readonly variable: string;
  private readonly maxDepth: number;
  constructor(list: Token[], variable: string, maxDepth: number) {
    this.list = list;
    this.variable = variable;
    this.maxDepth = maxDepth;
  }

  private get now() {
    return this.list[this.i];
  }

  /** A complaint about the current spot that says what came just before it. */
  private stuck(): ExprError {
    const { k, s, at } = this.now;
    const before = this.list[this.i - 1];
    if (!before) return new ExprError(k === "end" ? "Type an expression." : `It can't start with "${s}".`, at);
    return new ExprError(`I got stuck after the "${before.s}".`, at);
  }

  all(): Expr {
    const e = this.sum();
    if (this.now.k === ")") throw new ExprError('There\'s a ")" with no "(" to match.', this.now.at);
    if (this.now.k !== "end") throw this.stuck();
    return e;
  }

  private sum(): Expr {
    let e = this.term();
    for (;;) {
      const { k } = this.now;
      if (k !== "+" && k !== "-") return e;
      this.i++;
      e = (k === "+" ? add : sub)(e, this.term());
    }
  }

  private term(): Expr {
    let e = this.factor();
    let minus = false;
    // A leading minus covers the whole term: -2x is -(2x), and -x^2 is -(x^2).
    if (e.k === "neg") [e, minus] = [e.a, true];
    for (;;) {
      const { k, at } = this.now;
      if (k === "*" || k === "/") {
        this.i++;
        e = (k === "*" ? mul : div)(e, this.factor());
      } else if (k === "num") {
        const before = this.list[this.i - 1];
        if (before.k !== ")")
          throw new ExprError(
            before.k === "var"
              ? `Write ${this.now.s}${this.variable} to multiply, or ${this.variable}^${this.now.s} for a power.`
              : `What goes between "${before.s}" and "${this.now.s}"?`,
            at,
          );
        e = mul(e, this.factor());
      } else if (k === "var" || k === "(") e = mul(e, this.factor());
      else return minus ? neg(e) : e;
    }
  }

  /** Signs in front, then one thing that may have a power. */
  private factor(): Expr {
    let minuses = 0;
    while (this.now.k === "-" || this.now.k === "+") {
      if (this.now.k === "-") minuses++;
      this.i++;
    }
    let e = this.power();
    for (; minuses > 0; minuses--) e = neg(e);
    return e;
  }

  private power(): Expr {
    const base = this.atom();
    const { k, s, at } = this.now;
    if (k !== "^" && k !== "sup") return base;
    this.i++;
    let digits = s;
    if (k === "^") {
      const wrapped = this.now.k === "(" && this.list[this.i + 1].k === "num" && this.list[this.i + 2].k === ")";
      if (wrapped) this.i++;
      if (this.now.k === "end") throw this.stuck();
      digits = this.now.k === "num" ? this.now.s : "";
      this.i += wrapped ? 2 : 1;
    }
    const e = /^\d{1,3}$/.test(digits) ? Number(digits) : NaN;
    if (!(e <= MAX_DEGREE)) throw new ExprError(`Powers can only be whole numbers from 0 to ${MAX_DEGREE}.`, at);
    if (this.now.k === "^" || this.now.k === "sup") throw new ExprError("Use one power at a time.", this.now.at);
    return pow(base, e);
  }

  private atom(): Expr {
    const { k, s, at } = this.now;
    if (k === "num") {
      const tidy = tidyNumber(s);
      const v = numberValue(tidy);
      if (v.n > MAX_NUMBER || v.d > MAX_NUMBER) throw new ExprError("That number is too big.", at);
      this.i++;
      return num(tidy);
    }
    if (k === "var") {
      this.i++;
      return letter(this.variable);
    }
    if (k !== "(") throw this.stuck();
    if (++this.depth > this.maxDepth) throw new ExprError("That's too many parentheses inside parentheses.", at);
    this.i++;
    const e = this.sum();
    if (this.now.k === "end") throw new ExprError('A "(" is missing its ")".', at);
    if (this.now.k !== ")") throw this.stuck();
    this.i++;
    this.depth--;
    return e;
  }
}

export function parseExpr(src: string, { variable = "x", rendered = false }: ParseOptions = {}): Parsed {
  const max = rendered ? 4 * MAX_LENGTH : MAX_LENGTH;
  try {
    // The first check keeps a huge paste from being read at all. Spaces are free after that.
    if (src.length > 8 * MAX_LENGTH || src.replace(/\s/g, "").length > max)
      throw new ExprError(`That's too long. Keep it to ${MAX_LENGTH} characters.`, MAX_LENGTH);
    const expr = new Reader(tokens(src, variable), variable, rendered ? 4 * MAX_DEPTH : MAX_DEPTH).all();
    toPoly(expr); // refuses dividing by x, big powers and big numbers
    return { ok: true, expr };
  } catch (e) {
    if (e instanceof ExprError) return { ok: false, error: e.message, at: e.at };
    throw e;
  }
}

/** For text known to be good, such as the game's own. Throws if it isn't. */
export function mustParse(src: string, variable = "x"): Expr {
  const r = parseExpr(src, { variable, rendered: true });
  if (!r.ok) throw new Error(`"${src}": ${r.error}`);
  return r.expr;
}
