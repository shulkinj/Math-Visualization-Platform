/** The private challenges: match-point targets (a bonus) and constraint cards (a rule for what you write). */
import { shuffle } from "../../core/math";
import {
  add,
  agreementPoints,
  equivalent,
  eqQ,
  evaluate,
  fromPoly,
  mul,
  mustParse,
  negQ,
  num,
  q,
  render,
  sub,
  toPoly,
  variable as letter,
  type Expr,
  type QPoly,
} from "../../core/math/expr";
import { disguises, goodDisguises, typable } from "./disguise";
import type { RoundPlan } from "./schedule";

export type Kind = RoundPlan["kind"];

/** What a challenge needs to know about the prompt. */
export interface Task {
  expression: string;
  variable: string;
  mistakes: readonly { expr: string }[];
}

// ---------- Match-point ----------

/** Targets are whole numbers from −3 to 3. */
export const TARGETS = [-3, -2, -1, 0, 1, 2, 3] as const;

export const sameValueAt = (a: Expr, b: Expr, x: number) => eqQ(evaluate(a, x), evaluate(b, x));
/** A fake that equals the truth at the target, and isn't the truth. */
export const hitsTarget = (fake: Expr, truth: Expr, x0: number) =>
  sameValueAt(fake, truth, x0) && !equivalent(fake, truth);

/** There is always one: the truth plus k(x − x0), which is 0 only at the target. */
export function matchFake(
  { expression, variable }: Pick<Task, "expression" | "variable">,
  x0: number,
  k: number,
): string {
  const e = mustParse(expression, variable);
  const extra = toPoly(mul(num(Math.abs(k)), sub(letter(variable), x0 < 0 ? { k: "neg", a: num(-x0) } : num(x0))));
  const sum = toPoly((k < 0 ? sub : add)(fromPoly(toPoly(e), variable), fromPoly(extra, variable)));
  return render(fromPoly(sum, variable)).text;
}

// ---------- Constraint cards ----------

export const CARD_IDS = [
  "squared",
  "parens",
  "three",
  "two",
  "noMinus",
  "division",
  "big",
  "testProof",
  "wild",
] as const;
export type CardId = (typeof CARD_IDS)[number];

const some = (e: Expr, test: (e: Expr) => boolean): boolean =>
  test(e) || ("a" in e && some(e.a, test)) || ("b" in e && some(e.b, test));

/** Terms as written: 3x − 2 + 0 has three. */
export const countTerms = (e: Expr): number => (e.k === "add" || e.k === "sub" ? countTerms(e.a) + 1 : 1);

/**
 * Is there a parenthesis with something to work out inside it? Not (−2) or (x), and not one that only the display
 * puts in, like (1/2)x. Needless ones, like (3x) − 6, are gone by the time anyone sees the card, so they don't count.
 */
function hasBracket(e: Expr): boolean {
  const { text } = render(e);
  const open: number[] = [];
  return [...text].some((c, i) => {
    if (c === "(") open.push(i);
    if (c !== ")") return false;
    return !/^−?(\d+(\.\d+)?(\/\d+)?|[a-z])$/i.test(text.slice(open.pop()! + 1, i));
  });
}

interface CardDef {
  title: string;
  /** What to do, in a few words. */
  rule: string;
  kinds: readonly Kind[];
  test(e: Expr, truth: Expr): boolean;
}

const BOTH = ["fake", "truths"] as const;
export const CARDS: Record<CardId, CardDef> = {
  squared: { title: "Squared", rule: "Use a ^2 somewhere", kinds: BOTH, test: (e) => some(e, (n) => n.k === "pow" && n.e === 2) }, // prettier-ignore
  parens: { title: "Parentheses", rule: "Use a parenthesis with math inside", kinds: BOTH, test: hasBracket },
  three: { title: "Three terms", rule: "Write exactly three terms", kinds: BOTH, test: (e) => countTerms(e) === 3 },
  two: { title: "Two terms", rule: "Write exactly two terms", kinds: BOTH, test: (e) => countTerms(e) === 2 },
  noMinus: { title: "No minus signs", rule: "Don't use a single minus sign", kinds: BOTH, test: (e) => !some(e, (n) => n.k === "neg" || n.k === "sub") }, // prettier-ignore
  division: { title: "Has a division", rule: "Divide by something", kinds: BOTH, test: (e) => some(e, (n) => n.k === "div") }, // prettier-ignore
  big: { title: "Big number", rule: "Use a number that's 10 or more", kinds: BOTH, test: (e) => some(e, (n) => n.k === "num" && Number(n.s) >= 10) }, // prettier-ignore
  testProof: {
    title: "Test-proof",
    rule: "Don't match the real one at −2, −1, 0, 1 or 2",
    kinds: ["fake"],
    test: (e, truth) => agreementPoints(e, truth, [-2, 2]).length === 0,
  },
  wild: { title: "Wild", rule: "Anything goes!", kinds: BOTH, test: () => true },
};

export const satisfies = (card: CardId, e: Expr, truth: Expr) => CARDS[card].test(e, truth);

const change = (p: QPoly, i: number, by: bigint): QPoly =>
  Array.from({ length: Math.max(p.length, i + 1) }, (_, j) => {
    const c = p[j] ?? q(0);
    return j === i ? q(c.n + by * c.d, c.d) : c;
  });
const abs = (p: QPoly): QPoly => p.map((c) => (c.n < 0n ? negQ(c) : c));

/** Things that aren't equal to the prompt: real mistakes, small slips, and the truth plus k(x − x0). */
function wrongs(t: Task): (() => Expr)[] {
  const read = (s: string) => mustParse(s, t.variable);
  const p = toPoly(read(t.expression));
  const from = (make: () => QPoly) => () => fromPoly(make(), t.variable);
  return [
    ...t.mistakes.map((m) => () => read(m.expr)),
    from(() => abs(p)),
    from(() => change(abs(p), 0, 1n)),
    ...[1n, -1n, 2n, 10n].map((by) => from(() => change(p, 0, by))),
    ...[1n, -1n].map((by) => from(() => change(p, 1, by))),
    ...[-1, 1, 2, 3].map((x0) => () => read(matchFake(t, x0, x0 % 2 ? 1 : -1))),
  ];
}

/**
 * Something a student could really type that satisfies the card, or null if there's nothing. Cards are only dealt
 * when this finds something. Bots use it too, with `rng` for variety.
 */
export function findSatisfier(card: CardId, task: Task, kind: Kind = "fake", rng?: () => number): string | null {
  if (!CARDS[card].kinds.includes(kind)) return null;
  const truth = mustParse(task.expression, task.variable);
  const mix = <T>(list: T[]) => (rng ? shuffle(rng, list) : list);
  if (kind === "truths") {
    const found = mix(goodDisguises(truth, task.variable)).find((e) => satisfies(card, e, truth));
    return found ? render(found).text : null;
  }
  for (const make of mix(wrongs(task))) {
    const wrong = make();
    if (equivalent(wrong, truth)) continue;
    // As it is first, then written in other ways.
    for (const e of [wrong, ...mix(disguises(wrong, task.variable))])
      if (satisfies(card, e, truth) && typable(e, task.variable)) return render(e).text;
  }
  return null;
}

/** The cards that can be dealt for this prompt. */
export const eligibleCards = (task: Task, kind: Kind): CardId[] =>
  CARD_IDS.filter((c) => c === "wild" || findSatisfier(c, task, kind) !== null);

// ---------- Dealing ----------

export type Challenge = { k: "match"; x0: number } | { k: "card"; card: CardId };

export interface Dealt {
  challenge: Challenge;
  /** How many more targets than cards they've had. */
  lead: number;
}

/**
 * One challenge for each player at most. When both sorts are on, everyone gets whichever they've had less of, and
 * ties are split down the middle, so over a game nobody's two counts differ by more than one. After a long run of
 * only one sort that can't be made up, so the count starts again from there.
 */
export function dealChallenges(
  players: readonly { id: string; lead?: number }[],
  plan: RoundPlan,
  task: Task,
  rng: () => number,
): Record<string, Dealt> {
  const { matchPoint, constraints } = plan.mechanics;
  if (!matchPoint && !constraints) return {};
  let turn = rng() < 0.5;
  const deck = constraints ? shuffle(rng, eligibleCards(task, plan.kind)) : [];
  const targets = shuffle(rng, TARGETS);
  let [cards, aims] = [0, 0];
  const out: Record<string, Dealt> = {};
  for (const { id, lead: had = 0 } of shuffle(rng, players)) {
    const both = matchPoint && constraints;
    const lead = both && Math.abs(had) > 2 ? 0 : had;
    const match = both ? (lead === 0 ? (turn = !turn) : lead < 0) : matchPoint;
    out[id] = match
      ? { challenge: { k: "match", x0: targets[aims++ % targets.length] }, lead: lead + 1 }
      : { challenge: { k: "card", card: deck[cards++ % deck.length] }, lead: lead - 1 };
  }
  return out;
}
