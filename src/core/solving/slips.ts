import {
  abs,
  add,
  bodyTex,
  compares,
  canonKey,
  div,
  eqR,
  evalSide,
  isOne,
  isZero,
  mul,
  neg,
  newId,
  ONE,
  otherSide,
  relOf,
  reverse,
  rat,
  ratTex,
  ratTexParen,
  signedTex,
  sub,
  withSides,
  ZERO,
  type Equation,
  type Item,
  type Order,
  type Rat,
  type Side,
  type Tag,
} from "../algebra";
import type { WrongStep } from "./mistakes";

/** A wrong step someone could take from an equation. */
export interface Slip {
  /** The same for the same equation, so it can be saved and found again. */
  key: string;
  mistake: WrongStep;
  /** The term or group it starts from. */
  side: Side;
  at: number;
  like: "move" | "combine" | "distribute" | "scale" | "swap";
  /** The kind of move it looks like, so that its color doesn't give it away. */
  tag: Tag;
  /** As a move to choose. */
  label: string;
  /** As a step already taken, without giving the mistake away. */
  said: string;
  result: Equation;
}

/* ---------------------------------------------------------------- what an equation's answer is */

/** One number, or every number on one side of it for an inequality. */
export type Answer = (Rat & { rel?: Order }) | "none" | "all";

const lineOf = (items: Item[]) => {
  const c = evalSide(items, ZERO);
  return { m: sub(evalSide(items, ONE), c), c };
};
export function answerOf(eq: Equation): Answer {
  const l = lineOf(eq.left);
  const r = lineOf(eq.right);
  const m = sub(l.m, r.m);
  const c = sub(r.c, l.c);
  if (isZero(m)) return compares(ZERO, relOf(eq), c) ? "all" : "none";
  return eq.rel ? { ...div(c, m), rel: m.n < 0 ? reverse(eq.rel) : eq.rel } : div(c, m);
}
export const sameAnswer = (a: Answer, b: Answer) =>
  typeof a === "string" || typeof b === "string" ? a === b : eqR(a, b) && a.rel === b.rel;

/* ---------------------------------------------------------------- the slips */

const $ = (tex: string) => `$${tex}$`;
const scaled = (i: Item, k: Rat): Item =>
  i.type === "term" ? { ...i, coef: mul(i.coef, k) } : { ...i, factor: mul(i.factor, k) };
/** Drops zeros, and parentheses with nothing in front. */
const tidy = (items: Item[]): Item[] =>
  items.flatMap((i): Item[] => (i.type === "term" ? (isZero(i.coef) ? [] : [i]) : isOne(i.factor) ? i.terms : [i]));
const front = (i: Item) => (i.type === "term" ? i.coef : i.factor);

const TAGS: Record<Slip["like"], Tag> = {
  move: "shortcut",
  combine: "structure",
  distribute: "structure",
  scale: "both",
  swap: "shortcut",
};

/** "Divide by 3", or "Multiply by 4" to undo a fraction. */
const undoing = (k: Rat) =>
  k.d === 1 ? { verb: "Divide", did: "Divided", by: k } : { verb: "Multiply", did: "Multiplied", by: div(ONE, k) };

/** Every common wrong step from here. None of them keeps the same answer, so each one really is wrong. */
export function slipsAt(eq: Equation): Slip[] {
  const out: Slip[] = [];
  const answer = answerOf(eq);

  for (const side of ["left", "right"] as const) {
    const items = eq[side];
    const o = otherSide(side);
    const alone = items.length === 1;

    items.forEach((item, at) => {
      const say = (
        mistake: WrongStep,
        like: Slip["like"],
        label: string,
        said: string,
        here: Item[],
        there: Item[] = eq[o],
        { extra = "", turns = false, tag = TAGS[like] }: { extra?: string; turns?: boolean; tag?: Tag } = {},
      ) => {
        const sides = { [side]: tidy(here), [o]: tidy(there) } as unknown as Equation;
        const result = withSides(eq, sides.left, sides.right, turns);
        if (!sameAnswer(answerOf(result), answer))
          out.push({ key: `${mistake}:${side}:${at}${extra}`, mistake, side, at, like, tag, label, said, result });
      };
      const swapIn = (...next: Item[]) => items.flatMap((i) => (i === item ? next : [i]));
      const k = front(item);

      // Moving a term or group to the other side.
      if (!alone) {
        say(
          "sign-not-changed",
          "move",
          `Move ${$(signedTex(item))} to the other side`,
          `Moved ${$(signedTex(item))} to the other side.`,
          swapIn(),
          [...eq[o], item],
        );
        if (item.type === "term") {
          const body = $(bodyTex(item.kind, abs(k)));
          say(
            "one-side-only",
            "move",
            k.n > 0 ? `Subtract ${body} from the ${side} side` : `Add ${body} to the ${side} side`,
            k.n > 0 ? `Subtracted ${body}.` : `Added ${body}.`,
            swapIn(),
            eq[o],
            { tag: "both" },
          );
          if (eq.rel) {
            const undo = { ...item, id: newId(), coef: neg(k) };
            say(
              "flipped-without-reason",
              "move",
              k.n > 0 ? `Subtract ${body} from both sides` : `Add ${body} to both sides`,
              k.n > 0 ? `Subtracted ${body}.` : `Added ${body}.`,
              swapIn(),
              [...eq[o], undo],
              { turns: true, tag: "both" },
            );
          }
        }
      }

      // Undoing the number in front.
      const holdsX = item.type === "group" || item.kind === "x";
      if (holdsX && !isOne(k)) {
        const { verb, did, by } = undoing(k);
        const undone = scaled(item, div(ONE, k));
        const others = eq[o].map((i) => scaled(i, div(ONE, k)));
        const turns = k.n < 0;
        if (alone) {
          if (eq.rel)
            say(
              turns ? "kept-sign-direction" : "flipped-without-reason",
              "scale",
              `${verb} both sides by ${$(ratTexParen(by))}`,
              `${did} by ${$(ratTex(by))}.`,
              [undone],
              others,
              { turns: !turns },
            );
          // With just a minus in front, this looks the same as dropping the negative.
          if (!isOne(neg(k)))
            say(
              "one-side-only",
              "scale",
              `${verb} the ${side} side by ${$(ratTexParen(by))}`,
              `${did} by ${$(ratTex(by))}.`,
              [undone],
              eq[o],
              { turns },
            );
          if (k.n < 0) {
            const wrong = eq[o].map((i) => scaled(i, div(ONE, abs(k))));
            say(
              "dropped-negative",
              "scale",
              `${verb} both sides by ${$(ratTexParen(by))}`,
              `${did} by ${$(ratTex(by))}.`,
              [undone],
              wrong,
              { turns },
            );
          }
          if (item.type === "term" && k.d === 1 && k.n > 1)
            say(
              "subtracted-instead-of-dividing",
              "scale",
              `Subtract ${$(ratTex(by))} from both sides`,
              `Subtracted ${$(ratTex(by))}.`,
              [undone],
              [...eq[o], { type: "term", id: newId(), kind: "c", coef: neg(k) }],
            );
          if (k.d > 1) {
            const again =
              k.n === 1
                ? { verb: "Divide", did: "Divided", by: rat(k.d) }
                : { verb: "Multiply", did: "Multiplied", by: k };
            say(
              "repeated-instead-of-undoing",
              "scale",
              `${again.verb} both sides by ${$(ratTexParen(again.by))}`,
              `${again.did} by ${$(ratTex(again.by))}.`,
              [undone],
              eq[o].map((i) => scaled(i, k)),
              { turns },
            );
          }
        } else if (k.n > 0) {
          say(
            "scaled-part-of-a-side",
            "scale",
            `${verb} both sides by ${$(ratTexParen(by))}`,
            `${did} by ${$(ratTex(by))}.`,
            swapIn(undone),
            others,
          );
        }
      }

      if (item.type === "group") {
        if (isOne(k)) return;
        const spread = (wrongly: (c: Rat) => Rat) =>
          item.terms.map((t, j) => ({ ...t, coef: j === 0 ? mul(t.coef, k) : wrongly(t.coef) }));
        const label = `Distribute the ${$(ratTex(k))}`;
        const said = `Distributed the ${$(ratTex(k))}.`;
        say("distributed-to-first-term-only", "distribute", label, said, swapIn(...spread((c) => c)));
        if (k.n < 0)
          say("lost-negative-when-distributing", "distribute", label, said, swapIn(...spread((c) => neg(mul(c, k)))));
        return;
      }

      // Combining this term with a later one.
      items.forEach((other, j) => {
        if (j <= at || other.type !== "term") return;
        const label = `Combine ${$(signedTex(item))} with ${$(signedTex(other))}`;
        const into = (coef: Rat, kind = item.kind) =>
          items.flatMap((i) => (i === other ? [] : i === item ? [{ ...item, kind, coef }] : [i]));
        const pair = (mistake: WrongStep, coef: Rat, kind = item.kind) =>
          say(mistake, "combine", label, "Combined terms.", into(coef, kind), eq[o], { extra: `+${j}` });
        if (other.kind !== item.kind) pair("combined-unlike-terms", add(item.coef, other.coef), "x");
        else {
          if (item.kind === "x") pair("multiplied-like-terms", mul(item.coef, other.coef));
          if (other.coef.n < 0) pair("ignored-minus-when-combining", sub(item.coef, other.coef));
        }
      });
    });
  }
  if (eq.rel) {
    const result: Equation = { left: eq.right, right: eq.left, rel: eq.rel };
    if (!sameAnswer(answerOf(result), answer))
      out.push({
        key: "swapped-without-reversing:left:0",
        mistake: "swapped-without-reversing",
        side: "left",
        at: 0,
        like: "swap",
        tag: TAGS.swap,
        label: "Swap the two sides",
        said: "Swapped the sides.",
        result,
      });
  }
  return out;
}

/**
 * The wrong steps to offer beside a selected term, or beside the whole equation when nothing is selected, worded as
 * the real moves are there.
 */
export const slipsFor = (eq: Equation, itemId: string | null): Slip[] =>
  slipsAt(eq).flatMap((s) => {
    if (s.like === "swap") return itemId === null ? [s] : [];
    const mine = eq[s.side][s.at];
    if (s.like !== "combine") return mine.id === itemId ? [s] : [];
    const partner = eq[s.side][Number(s.key.split("+")[1])];
    if (itemId === null) return [s.mistake === "combined-unlike-terms" ? s : { ...s, label: "Combine like terms" }];
    const other = itemId === mine.id ? partner : itemId === partner.id ? mine : null;
    return other ? [{ ...s, label: `Combine with ${$(signedTex(other))}` }] : [];
  });

/** Whether two equations look the same, whatever order their terms are in. */
export const looksSame = (a: Equation, b: Equation) => canonKey(a) === canonKey(b);

/* ---------------------------------------------------------------- in plain text, for the teacher */

const amount = (r: Rat) => (r.d === 1 ? `${Math.abs(r.n)}` : `${Math.abs(r.n)}/${r.d}`);
const termText = (kind: "x" | "c", r: Rat) => {
  if (kind === "c") return amount(r);
  return `${Math.abs(r.n) === 1 ? "" : Math.abs(r.n)}x${r.d === 1 ? "" : `/${r.d}`}`;
};
const sideText = (items: Item[]): string =>
  items
    .map((i, n) => {
      const k = front(i);
      const inside = i.type === "group" ? `(${sideText(i.terms)})` : "";
      const body =
        i.type === "term"
          ? termText(i.kind, k)
          : isOne(abs(k))
            ? inside
            : `${k.d === 1 ? amount(k) : `(${amount(k)})`}${inside}`;
      return n === 0 ? `${k.n < 0 ? "−" : ""}${body}` : ` ${k.n < 0 ? "−" : "+"} ${body}`;
    })
    .join("") || "0";
const REL_TEXT = { "=": "=", "<": "<", ">": ">", "<=": "≤", ">=": "≥" } as const;
export const equationText = (eq: Equation) => `${sideText(eq.left)} ${REL_TEXT[relOf(eq)]} ${sideText(eq.right)}`;
/** "x = 4" or "x ≤ 4". */
export const solutionText = (value: Rat, rel?: Order) => `x ${REL_TEXT[rel ?? "="]} ${numberText(value)}`;
export const numberText = (r: Rat) => `${r.n < 0 ? "−" : ""}${amount(rat(r.n, r.d))}`;
