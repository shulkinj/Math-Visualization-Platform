import { add, div, isZero, mul, neg, rat, sub, type Rat } from "../../core/math/rational";

/*
 * Working out an expression one sign at a time, in any order. Nothing here is "wrong" until people agree on an order:
 * `agreed` knows that order, and the rest doesn't care.
 */

export type Sign = "+" | "−" | "×" | "÷";

/** How a value was made. A leaf remembers which number of the expression it is. */
export type Tree =
  | { kind: "num"; id: number; v: number }
  | { kind: "two"; sign: Sign; a: Tree; b: Tree }
  | { kind: "neg"; a: Tree }
  | { kind: "pow"; a: Tree; n: number };

/** A piece of the line on screen. Ids are places in the starting expression, so they last. */
export type Item =
  | { kind: "value"; id: number; tree: Tree; value: Rat }
  | { kind: "two"; id: number; sign: Sign }
  | { kind: "neg"; id: number }
  | { kind: "pow"; id: number; n: number }
  | { kind: "open"; id: number }
  | { kind: "close"; id: number };
export type Line = readonly Item[];
type Value = Extract<Item, { kind: "value" }>;

export const MAX_NUMBERS = 5;
const MAX_ACTIONS = 6;
const BIGGEST = 99;
/** Past this, answers stop being worth looking at. */
const TOO_BIG = 1e9;

export type ReadResult = { ok: true; line: Line } | { ok: false; error: string };

/** Reads "2 + 3 * 4 - 1", "-3^2" or "(2 + 3) × 4". */
export function read(text: string): ReadResult {
  const no = (error: string): ReadResult => ({ ok: false, error });
  const parts = text
    .replace(/\*\*/g, "^")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .match(/\d+|\S/g);
  if (!parts) return no("Write an expression, such as 2 + 3 × 4 − 1.");
  const line: Item[] = [];
  /** Whether a number should come next, rather than a sign. */
  let start = true;
  let depth = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    const id = line.length;
    const last = line.at(-1)?.kind;
    if (/^\d+$/.test(p)) {
      if (!start) return no("Put a sign between the numbers.");
      const v = Number(p);
      if (v > BIGGEST) return no(`Use numbers up to ${BIGGEST}.`);
      line.push({ kind: "value", id, tree: { kind: "num", id, v }, value: rat(v) });
      start = false;
    } else if (p === "(") {
      if (!start) return no("Put a sign before the parentheses.");
      line.push({ kind: "open", id });
      depth++;
    } else if (p === ")") {
      if (start || depth === 0) return no("The parentheses don't match up.");
      line.push({ kind: "close", id });
      depth--;
    } else if (p === "^") {
      const n = Number(parts[++i]);
      if (start || last === "pow") return no("Put a power right after a number.");
      if (n !== 2 && n !== 3) return no("Use 2 or 3 as a power.");
      line.push({ kind: "pow", id, n });
    } else {
      const sign = ({ "+": "+", "-": "−", "−": "−", "*": "×", "×": "×", "·": "×", "/": "÷", "÷": "÷" } as const)[p];
      if (!sign) return no("Use whole numbers with +, −, ×, ÷, ^ and parentheses.");
      if (!start) line.push({ kind: "two", id, sign });
      else if (sign === "−" && last !== "neg") line.push({ kind: "neg", id });
      else return no("Put a number between the signs.");
      start = true;
    }
  }
  if (start) return no("It ends before its last number.");
  if (depth > 0) return no("The parentheses don't match up.");
  const values = line.filter((x) => x.kind === "value").length;
  const actions = actionsIn(line).length;
  if (actions === 0) return no("Use at least one sign.");
  if (values > MAX_NUMBERS || actions > MAX_ACTIONS)
    return no(`That's too long. Use up to ${MAX_NUMBERS} numbers and ${MAX_ACTIONS} signs and powers.`);
  if (biggest(line) > TOO_BIG) return no("Some of the answers would be enormous. Use smaller numbers.");
  return { ok: true, line: unwrap(line) };
}

const actionsIn = (line: Line) => line.filter((x) => x.kind === "two" || x.kind === "neg" || x.kind === "pow");

/** An upper limit on any answer, whatever the order. */
function biggest(line: Line): number {
  let size = 1;
  for (const x of line) if (x.kind === "value") size *= x.value.n + 1;
  for (const x of line) if (x.kind === "pow") size **= x.n;
  return size;
}

/** Parentheses with a single number left inside have done their job. */
function unwrap(line: Line): Line {
  const at = line.findIndex((x, i) => x.kind === "open" && line[i + 2]?.kind === "close");
  return at < 0 ? line : unwrap([...line.slice(0, at), line[at + 1], ...line.slice(at + 3)]);
}

/** The places in the line that a sign would use up, or null while something is in between. */
export function reach(line: Line, id: number): number[] | null {
  const at = line.findIndex((x) => x.id === id);
  const item = line[at];
  if (!item || item.kind === "value" || item.kind === "open" || item.kind === "close") return null;
  const needs = item.kind === "two" ? [at - 1, at, at + 1] : item.kind === "neg" ? [at, at + 1] : [at - 1, at];
  return needs.every((i) => i === at || line[i]?.kind === "value") ? needs : null;
}

/** The signs that can be worked out now, from left to right. */
export const ready = (line: Line): number[] => line.filter((x) => reach(line, x.id)).map((x) => x.id);

export type Tapped = { ok: true; line: Line; made: Value; from: Item[] } | { ok: false; why: "blocked" | "zero" };

/** Works out one sign with the numbers beside it. */
export function tap(line: Line, id: number): Tapped {
  const used = reach(line, id);
  if (!used) return { ok: false, why: "blocked" };
  const from = used.map((i) => line[i]);
  const [first, second] = from.filter((x) => x.kind === "value");
  const item = line.find((x) => x.id === id)!;
  let tree: Tree;
  let value: Rat;
  if (item.kind === "two") {
    if (item.sign === "÷" && isZero(second.value)) return { ok: false, why: "zero" };
    tree = { kind: "two", sign: item.sign, a: first.tree, b: second.tree };
    value = { "+": add, "−": sub, "×": mul, "÷": div }[item.sign](first.value, second.value);
  } else if (item.kind === "pow") {
    tree = { kind: "pow", a: first.tree, n: item.n };
    value = Array.from({ length: item.n }).reduce<Rat>((v) => mul(v, first.value), rat(1));
  } else {
    tree = { kind: "neg", a: first.tree };
    value = neg(first.value);
  }
  const made: Value = { kind: "value", id, tree, value };
  return { ok: true, line: unwrap([...line.slice(0, used[0]), made, ...line.slice(used.at(-1)! + 1)]), made, from };
}

export const finished = (line: Line): Value | null => (line.length === 1 && line[0].kind === "value" ? line[0] : null);

/** Two ways are the same when they group the numbers the same way, whichever sign was tapped first. */
export const keyOf = (t: Tree): string =>
  t.kind === "num"
    ? `#${t.id}`
    : t.kind === "two"
      ? `(${keyOf(t.a)}${t.sign}${keyOf(t.b)})`
      : t.kind === "neg"
        ? `(−${keyOf(t.a)})`
        : `(${keyOf(t.a)}^${t.n})`;

export interface Way {
  key: string;
  tree: Tree;
  value: Rat;
}

/** Every way to group it. Ways that divide by zero never finish, so they aren't here. */
export function allWays(start: Line): Way[] {
  const seen = new Set<string>();
  const ways = new Map<string, Way>();
  const go = (line: Line) => {
    const done = finished(line);
    if (done) {
      const key = keyOf(done.tree);
      ways.set(key, { key, tree: done.tree, value: done.value });
      return;
    }
    const state = line.map((x) => (x.kind === "value" ? keyOf(x.tree) : x.id)).join(" ");
    if (seen.has(state)) return;
    seen.add(state);
    for (const id of ready(line)) {
      const t = tap(line, id);
      if (t.ok) go(t.line);
    }
  };
  go(start);
  return [...ways.values()];
}

export const show = (r: Rat) => `${r.n < 0 ? "−" : ""}${Math.abs(r.n)}${r.d === 1 ? "" : `/${r.d}`}`;
export const sizeOf = (r: Rat) => r.n / r.d;

/** The ways sharing each answer, smallest answer first. */
export function byAnswer<W extends { value: Rat }>(ways: readonly W[]): { answer: string; ways: W[] }[] {
  const groups = new Map<string, W[]>();
  for (const w of [...ways].sort((a, b) => sizeOf(a.value) - sizeOf(b.value)))
    groups.set(show(w.value), [...(groups.get(show(w.value)) ?? []), w]);
  return [...groups].map(([answer, ws]) => ({ answer, ways: ws }));
}

/* ------------------------------------------------------------------ the order people agreed on */

const RANK = { "+": 1, "−": 1, "×": 2, "÷": 2, neg: 3, pow: 4 } as const;
const rankOf = (x: Item) => (x.kind === "two" ? RANK[x.sign] : x.kind === "neg" || x.kind === "pow" ? RANK[x.kind] : 0);

/** The next sign under the usual agreement: innermost parentheses, then rank, then left to right. */
export function nextAgreed(line: Line): number {
  const open = line.findLastIndex((x) => x.kind === "open");
  const close = open < 0 ? line.length : line.findIndex((x, i) => i > open && x.kind === "close");
  const inside = line.slice(open + 1, close).filter((x) => reach(line, x.id));
  return inside.reduce((best, x) => (rankOf(x) > rankOf(best) ? x : best)).id;
}

/** Works it out in the agreed order. Null if that divides by zero. */
export function agreed(line: Line): Way | null {
  for (let now = line; ;) {
    const done = finished(now);
    if (done) return { key: keyOf(done.tree), tree: done.tree, value: done.value };
    const t = tap(now, nextAgreed(now));
    if (!t.ok) return null;
    now = t.line;
  }
}

/** What a tree is worth when its numbers are swapped for unrelated ones, so equal answers can't be luck. */
function probe(t: Tree, seed: number): number {
  switch (t.kind) {
    case "num":
      return 1 + ((Math.sqrt(2 + t.id) * (7.3 + seed)) % 1.7);
    case "neg":
      return -probe(t.a, seed);
    case "pow":
      return probe(t.a, seed) ** t.n;
    case "two": {
      const [a, b] = [probe(t.a, seed), probe(t.b, seed)];
      return t.sign === "+" ? a + b : t.sign === "−" ? a - b : t.sign === "×" ? a * b : a / b;
    }
  }
}

/**
 * Whether working out this sign now keeps what the line means under the agreement. In 2 × 3 + 4 × 5 either × can go
 * first, and in 2 + 3 + 4 either +, so this is kinder than insisting on one order.
 */
export function keepsMeaning(line: Line, id: number): boolean {
  const t = tap(line, id);
  const before = agreed(line);
  const after = t.ok && agreed(t.line);
  if (!before || !after) return false;
  return [0, 1.9].every((seed) => {
    const [a, b] = [probe(before.tree, seed), probe(after.tree, seed)];
    return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a));
  });
}

/* ------------------------------------------------------------------ writing it down */

const treeRank = (t: Tree) => (t.kind === "num" ? 5 : t.kind === "two" ? RANK[t.sign] : RANK[t.kind]);
const POWERS: Record<number, string> = { 2: "²", 3: "³" };

/** Written with only the parentheses this grouping needs under the agreement. */
export function write(t: Tree): string {
  const wrap = (part: Tree, needs: boolean) => (needs ? `(${write(part)})` : write(part));
  if (t.kind === "num") return String(t.v);
  if (t.kind === "neg") return `−${wrap(t.a, treeRank(t.a) <= RANK.neg)}`;
  if (t.kind === "pow") return `${wrap(t.a, treeRank(t.a) < 5)}${POWERS[t.n]}`;
  const rank = RANK[t.sign];
  return `${wrap(t.a, treeRank(t.a) < rank)} ${t.sign} ${wrap(t.b, treeRank(t.b) <= rank)}`;
}

/** The line as it stands. A worked-out negative gets parentheses beside a sign. */
export function writeLine(line: Line): string {
  return line
    .map((x, i) => {
      if (x.kind === "open") return "(";
      if (x.kind === "close") return ")";
      if (x.kind === "neg") return "−";
      if (x.kind === "pow") return POWERS[x.n];
      if (x.kind === "two") return ` ${x.sign} `;
      const next = line[i + 1]?.kind;
      return needsWrap(x.value, i > 0 && line[i - 1].kind !== "open", next === "pow")
        ? `(${show(x.value)})`
        : show(x.value);
    })
    .join("");
}
/** −3 after a sign, or anything but a plain number under a power, would be misread without parentheses. */
export const needsWrap = (v: Rat, afterSign: boolean, underPower: boolean) =>
  (v.n < 0 && (afterSign || underPower)) || (v.d !== 1 && underPower);

/** The work so far, as someone would write it down. A starting negative can be worked out without anything changing. */
export const writeWork = (lines: readonly Line[]) =>
  lines
    .map(writeLine)
    .filter((text, i, all) => text !== all[i - 1])
    .join("  →  ");
