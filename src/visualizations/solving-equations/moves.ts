import {
  type Equation,
  type Group,
  type Item,
  type Kind,
  type Side,
  type Term,
  bodyTex,
  itemSign,
  newId,
  otherSide,
  sideTex,
  signedTex,
  status,
  term,
  unsignedTex,
} from "./model";
import { abs, add, div, eqR, isOne, isZero, lcmInt, mul, neg, rat, ratTex, ratTexParen, type Rat } from "./rational";

// A move is played as a short sequence of frames, so the student sees *why*
// it works (the -5 appearing on both sides, the zero pair cancelling) before
// the tidy result lands.

export interface Pending {
  ids: string[];
  op: "mul" | "div";
  k: Rat;
  tone: "both" | "distribute";
}
export interface Frame {
  eq: Equation;
  pending?: Pending;
  cancel?: string[];
  fresh?: string[];
}
export interface MoveResult {
  frames: Frame[];
  result: Equation;
  /** What happened. Text with $TeX$ pieces. */
  label: string;
  /** Why it's allowed. Text with $TeX$ pieces. */
  why?: string;
}
export type Tag = "shortcut" | "both" | "structure";
export interface MoveOption {
  key: string;
  label: string;
  tag: Tag;
  run: () => MoveResult;
  /** Same result as another option: skipped by the solver. */
  duplicate?: boolean;
}

const $ = (tex: string) => `$${tex}$`;
const withSide = (eq: Equation, s: Side, items: Item[]): Equation =>
  s === "left" ? { left: items, right: eq.right } : { left: eq.left, right: items };
const negItem = (it: Item): Item => (it.type === "term" ? { ...it, coef: neg(it.coef) } : { ...it, factor: neg(it.factor) });
const unwrapIfOne = (g: Group): Item[] => (isOne(g.factor) ? g.terms : [g]);
const scaleItem = (it: Item, f: Rat): Item[] =>
  it.type === "term" ? [{ ...it, coef: mul(it.coef, f) }] : unwrapIfOne({ ...it, factor: mul(it.factor, f) });

// ---------- Moves ----------

/** The shortcut: a term jumps over the "=" and flips its sign. */
export function moveAcross(eq: Equation, s: Side, id: string): MoveResult {
  const item = eq[s].find((i) => i.id === id)!;
  const moved = negItem(item);
  const o = otherSide(s);
  const result = withSide(withSide(eq, s, eq[s].filter((i) => i.id !== id)), o, [...eq[o], moved]);
  const positive = itemSign(item) > 0;
  return {
    frames: [{ eq: result }],
    result,
    label: `Moved ${$(signedTex(item))} to the other side, where it became ${$(signedTex(moved))}.`,
    why: `A shortcut for ${positive ? "subtracting" : "adding"} ${$(unsignedTex(item))} ${positive ? "from" : "to"} both sides: on the ${s}, ${$(signedTex(item))} and ${$(signedTex(moved))} make zero.`,
  };
}

/** Add (or subtract) the same term on both sides. Any opposite pair it creates cancels. */
export function addToBoth(eq: Equation, kind: Kind, coef: Rat): MoveResult {
  const idL = newId();
  const idR = newId();
  const added: Equation = { left: [...eq.left, term(kind, coef, idL)], right: [...eq.right, term(kind, coef, idR)] };
  const cancel: string[] = [];
  const where: string[] = [];
  for (const [s, fid] of [
    ["left", idL],
    ["right", idR],
  ] as const) {
    const partner = eq[s].find((i) => i.type === "term" && i.kind === kind && eqR(i.coef, neg(coef)));
    if (partner) {
      cancel.push(partner.id, fid);
      where.push(s);
    }
  }
  const result = cancel.length
    ? { left: added.left.filter((i) => !cancel.includes(i.id)), right: added.right.filter((i) => !cancel.includes(i.id)) }
    : added;
  const frames: Frame[] = [{ eq: added, fresh: [idL, idR] }];
  if (cancel.length) frames.push({ eq: added, cancel }, { eq: result });
  const body = $(bodyTex(kind, abs(coef)));
  return {
    frames,
    result,
    label: coef.n > 0 ? `Added ${body} to both sides.` : `Subtracted ${body} from both sides.`,
    why: where.length
      ? `On the ${where.join(" and the ")}, a term and its opposite cancel to zero. Doing the same thing to both sides keeps them equal.`
      : "Doing the same thing to both sides keeps them equal, even when it doesn't help (yet).",
  };
}

/** Combine two like terms on the same side. */
export function combinePair(eq: Equation, s: Side, aId: string, bId: string): MoveResult {
  const items = eq[s];
  const a = items.find((i) => i.id === aId) as Term;
  const b = items.find((i) => i.id === bId) as Term;
  const without = items.filter((i) => i.id !== bId);
  const ai = without.findIndex((i) => i.id === aId);
  const reordered = [...without.slice(0, ai + 1), b, ...without.slice(ai + 1)];
  const sum = add(a.coef, b.coef);
  const frames: Frame[] = [];
  if (reordered.some((it, i) => it.id !== items[i].id)) frames.push({ eq: withSide(eq, s, reordered) });

  let side: Item[];
  if (isZero(sum)) {
    frames.push({ eq: withSide(eq, s, reordered), cancel: [aId, bId] });
    side = reordered.filter((i) => i.id !== aId && i.id !== bId);
  } else {
    side = reordered.filter((i) => i.id !== bId).map((i) => (i.id === aId ? { ...a, coef: sum } : i));
  }
  const result = withSide(eq, s, side);
  frames.push({ eq: result });
  return {
    frames,
    result,
    label: isZero(sum)
      ? `${$(signedTex(a))} and ${$(signedTex(b))} cancel out.`
      : `Combined ${$(sideTex([a, b]))} into ${$(sideTex([{ ...a, coef: sum }]))}.`,
    why:
      a.kind === "x"
        ? "They're like terms: both count x's, so their coefficients add."
        : "Both are plain numbers, so they simply add up.",
  };
}

function combinePlan(items: Item[]) {
  const byKind = new Map<Kind, Term[]>();
  for (const it of items) if (it.type === "term") byKind.set(it.kind, [...(byKind.get(it.kind) ?? []), it]);
  const changed = [...byKind.values()].some((ts) => ts.length > 1);
  const reordered: Item[] = [];
  const merged: Item[] = [];
  const zeroIds: string[] = [];
  const placed = new Set<Kind>();
  for (const it of items) {
    if (it.type === "group") {
      reordered.push(it);
      merged.push(it);
      continue;
    }
    if (placed.has(it.kind)) continue;
    placed.add(it.kind);
    const same = byKind.get(it.kind)!;
    reordered.push(...same);
    const sum = same.reduce<Rat>((acc, t) => add(acc, t.coef), rat(0));
    if (isZero(sum)) zeroIds.push(...same.map((t) => t.id));
    else merged.push({ ...it, coef: sum });
  }
  return { changed, reordered, merged, zeroIds };
}

/** Combine all like terms on both sides at once. Returns null if there's nothing to combine. */
export function combineAll(eq: Equation): MoveResult | null {
  const L = combinePlan(eq.left);
  const R = combinePlan(eq.right);
  if (!L.changed && !R.changed) return null;
  const reordered = { left: L.reordered, right: R.reordered };
  const result = { left: L.merged, right: R.merged };
  const frames: Frame[] = [{ eq: reordered }];
  const zeroIds = [...L.zeroIds, ...R.zeroIds];
  if (zeroIds.length) frames.push({ eq: reordered, cancel: zeroIds });
  frames.push({ eq: result });
  return {
    frames,
    result,
    label: "Combined like terms.",
    why: "Terms of the same kind add together: x-terms with x-terms, numbers with numbers.",
  };
}

/** Multiply or divide both sides by k. */
export function scaleBoth(eq: Equation, op: "mul" | "div", k: Rat): MoveResult {
  const f = op === "mul" ? k : div(rat(1), k);
  const all = [...eq.left, ...eq.right];
  const result = { left: eq.left.flatMap((i) => scaleItem(i, f)), right: eq.right.flatMap((i) => scaleItem(i, f)) };
  const unwrapped = all.some((i) => i.type === "group" && isOne(mul(i.factor, f)));
  const kTex = $(ratTexParen(k));
  return {
    frames: [{ eq, pending: { ids: all.map((i) => i.id), op, k, tone: "both" } }, { eq: result }],
    result,
    label: op === "mul" ? `Multiplied both sides by ${kTex}.` : `Divided both sides by ${kTex}.`,
    why:
      (op === "div"
        ? "Dividing a side divides every term on it, and equal amounts split the same way stay equal."
        : "Multiplying a side multiplies every term on it, and both sides stay equal.") +
      (unwrapped ? " Nothing is left multiplying the parentheses, so they drop away." : ""),
  };
}

/** Multiply the factor into each term inside the parentheses. */
export function distribute(eq: Equation, s: Side, gid: string): MoveResult {
  const g = eq[s].find((i) => i.id === gid) as Group;
  const k = g.factor;
  const inner = g.terms.map((t) => ({ ...t, coef: mul(t.coef, k) }));
  const result = withSide(eq, s, eq[s].flatMap((i) => (i.id === gid ? inner : [i])));
  if (isOne(k)) {
    return {
      frames: [{ eq: result }],
      result,
      label: "Removed the parentheses.",
      why: "Nothing multiplies the parentheses, so they don't change anything.",
    };
  }
  return {
    frames: [{ eq, pending: { ids: g.terms.map((t) => t.id), op: "mul", k, tone: "distribute" } }, { eq: result }],
    result,
    label: `Distributed the ${$(ratTex(k))}: ${$(unsignedTex({ ...g, factor: k }))} became ${$(sideTex(inner))}.`,
    why: `The ${$(ratTex(k))} multiplies the whole group, so it multiplies each term inside.`,
  };
}

export function swapSides(eq: Equation): MoveResult {
  const result = { left: eq.right, right: eq.left };
  return { frames: [{ eq: result }], result, label: "Swapped the sides.", why: "If a = b, then b = a." };
}

// ---------- Options offered to the student ----------

function isolateOption(eq: Equation, c: Rat): MoveOption {
  if (c.d === 1) {
    return { key: "iso", tag: "both", label: `Divide both sides by ${$(ratTexParen(c))}`, run: () => scaleBoth(eq, "div", c) };
  }
  const r = div(rat(1), c);
  return { key: "iso", tag: "both", label: `Multiply both sides by ${$(ratTexParen(r))}`, run: () => scaleBoth(eq, "mul", r) };
}

/** What a student can do with one top-level item. */
export function itemOptions(eq: Equation, s: Side, id: string): MoveOption[] {
  const item = eq[s].find((i) => i.id === id);
  if (!item) return [];
  const opts: MoveOption[] = [
    { key: "across", tag: "shortcut", label: `Move ${$(signedTex(item))} to the other side`, run: () => moveAcross(eq, s, id) },
  ];
  if (item.type === "term") {
    const body = $(bodyTex(item.kind, abs(item.coef)));
    opts.push({
      key: "both",
      tag: "both",
      duplicate: true,
      label: item.coef.n > 0 ? `Subtract ${body} from both sides` : `Add ${body} to both sides`,
      run: () => addToBoth(eq, item.kind, neg(item.coef)),
    });
    for (const like of eq[s]) {
      if (like.type === "term" && like.kind === item.kind && like.id !== id) {
        opts.push({
          key: `comb-${like.id}`,
          tag: "structure",
          label: `Combine with ${$(signedTex(like))}`,
          run: () => combinePair(eq, s, id, like.id),
        });
      }
    }
    if (eq[s].length === 1 && item.kind === "x" && !isOne(item.coef)) opts.push(isolateOption(eq, item.coef));
  } else {
    opts.push({
      key: "dist",
      tag: "structure",
      label: isOne(item.factor) ? "Remove the parentheses" : `Distribute the ${$(ratTex(item.factor))}`,
      run: () => distribute(eq, s, id),
    });
    if (eq[s].length === 1 && !isOne(item.factor)) opts.push(isolateOption(eq, item.factor));
  }
  return opts;
}

/** Moves on the whole equation. */
export function globalOptions(eq: Equation): MoveOption[] {
  const opts: MoveOption[] = [];
  const combined = combineAll(eq);
  if (combined) opts.push({ key: "combine", tag: "structure", label: "Combine like terms", run: () => combined });
  const den = [...eq.left, ...eq.right].reduce((l, i) => lcmInt(l, (i.type === "term" ? i.coef : i.factor).d), 1);
  if (den > 1) {
    opts.push({
      key: "clear",
      tag: "both",
      label: `Clear fractions: multiply both sides by ${$(String(den))}`,
      run: () => scaleBoth(eq, "mul", rat(den)),
    });
  }
  opts.push({ key: "swap", tag: "shortcut", label: "Swap the two sides", run: () => swapSides(eq) });
  return opts;
}

// ---------- Shortest solution (for "par") ----------

export function canonKey(eq: Equation): string {
  const key = (i: Item): string =>
    i.type === "term"
      ? `${i.kind}${i.coef.n}/${i.coef.d}`
      : `g${i.factor.n}/${i.factor.d}[${i.terms.map(key).sort().join(",")}]`;
  const side = (items: Item[]) => items.map(key).sort().join("+");
  return `${side(eq.left)}=${side(eq.right)}`;
}

/** Fewest moves to a finished state (solved, no solution, or always true), by breadth-first search. */
export function shortestPath(start: Equation, maxDepth = 9, maxStates = 20000): number | null {
  if (status(start).kind !== "solving") return 0;
  const seen = new Set([canonKey(start)]);
  let frontier = [start];
  for (let depth = 1; depth <= maxDepth; depth++) {
    const next: Equation[] = [];
    for (const eq of frontier) {
      const opts = [
        ...eq.left.flatMap((i) => itemOptions(eq, "left", i.id)),
        ...eq.right.flatMap((i) => itemOptions(eq, "right", i.id)),
        ...globalOptions(eq),
      ].filter((o) => !o.duplicate && o.key !== "swap");
      for (const o of opts) {
        const r = o.run().result;
        const k = canonKey(r);
        if (seen.has(k)) continue;
        seen.add(k);
        if (status(r).kind !== "solving") return depth;
        if (seen.size > maxStates) return null;
        next.push(r);
      }
    }
    frontier = next;
  }
  return null;
}
