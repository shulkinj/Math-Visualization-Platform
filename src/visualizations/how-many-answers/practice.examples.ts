import { definePracticeExamples } from "../../core/practice";
import { finished, nextAgreed, read, ready, show, tap, writeLine, type Line } from "./logic";
import practice, { type OrderProblem, type OrderResponse, type Reason } from "./practice";

const lineOf = (p: { text: string }): Line => {
  const r = read(p.text);
  if (!r.ok) throw new Error(r.error);
  return r.line;
};

/** Strictly by rank and left to right, which is one of the orders the checker allows. */
function strictly(p: { text: string }): number[] {
  const taps: number[] = [];
  for (let line = lineOf(p); line.length > 1;) {
    const id = nextAgreed(line);
    const t = tap(line, id);
    if (!t.ok) throw new Error(`Can't finish ${p.text}`);
    taps.push(id);
    line = t.line;
  }
  return taps;
}

/** The mistake in tapping this sign first, or null. Worked out from the signs' ranks, without any arithmetic. */
function slipIn(line: Line, id: number): string | null {
  const at = line.findIndex((x) => x.id === id);
  const mark = (i: number) => {
    const x = line[i];
    return !x || x.kind === "value" || x.kind === "open" || x.kind === "close"
      ? ""
      : x.kind === "two"
        ? x.sign
        : x.kind;
  };
  const me = mark(at);
  if (me === "pow") return null;
  if (me === "neg") return mark(at + 2) === "pow" ? "negative-before-power" : null;
  const [left, right] = [mark(at - 2), mark(at + 2)];
  if (right === "pow") return "power-took-too-much";
  if (me === "×" || me === "÷") return left === "÷" ? "right-before-left" : null;
  if (/[×÷]/.test(left + right)) return "added-before-multiplying";
  if (left === "neg") return "negative-took-too-much";
  return left === "−" ? "right-before-left" : null;
}

/** Follows a worked solution: its slips, by the step a reader would count, and the numbers it ends up with. */
function follow(p: OrderProblem) {
  const slips: { step: number; reason: Reason }[] = [];
  let line = lineOf(p);
  let steps = 0;
  for (const id of p.taps!) {
    const reason = slipIn(line, id) as Reason | null;
    if (reason) slips.push({ step: steps, reason });
    const t = tap(line, id);
    if (!t.ok) throw new Error(`Can't follow ${p.text}`);
    if (writeLine(t.line) !== writeLine(line)) steps++;
    line = t.line;
  }
  return { slips, steps, end: finished(line) };
}

type Wrong = { response: OrderResponse; mistake: string | null };

export default definePracticeExamples(practice, {
  solve: (p) => (p.mode === "spot" ? { spotted: follow(p).slips[0] } : { taps: strictly(p) }),

  wrong(p): Wrong[] {
    if (p.mode === "spot") {
      const { slips, steps } = follow(p);
      const [right] = slips;
      return [
        ...Array.from({ length: steps }, (_, step) => step)
          .filter((step) => step !== right.step)
          .map((step) => ({ response: { spotted: { ...right, step } }, mistake: "picked-a-correct-step" })),
        ...p
          .reasons!.filter((reason) => reason !== right.reason)
          .map((reason) => ({ response: { spotted: { ...right, reason } }, mistake: "misnamed-the-mistake" })),
        { response: { taps: [1] }, mistake: null },
      ];
    }
    const line = lineOf(p);
    const slips = ready(line).flatMap((id): Wrong[] => {
      const mistake = slipIn(line, id);
      return mistake ? [{ response: { taps: [id] }, mistake }] : [];
    });
    const right = strictly(p);
    // Stopping early, tapping something that isn't a sign, and an answer meant for the other mode.
    if (right.length > 1) slips.push({ response: { taps: right.slice(0, -1) }, mistake: null });
    return [
      ...slips,
      { response: { taps: [39] }, mistake: null },
      { response: { spotted: { step: 0, reason: "right-before-left" } }, mistake: null },
    ];
  },

  misfit(p, level) {
    const { text } = p;
    if (p.mode === "spot") {
      const { slips, steps, end } = follow(p);
      if (slips.length !== 1) return `has ${slips.length} mistakes`;
      if (steps < 2) return "only one step to choose from";
      if (new Set(p.reasons).size !== 3) return "needs three different reasons";
      if (!p.reasons!.includes(slips[0].reason)) return "the right reason isn't offered";
      if (!end || end.value.d !== 1) return "doesn't end on a whole number";
      let right = lineOf(p);
      for (const id of strictly(p)) {
        const t = tap(right, id);
        if (t.ok) right = t.line;
      }
      if (show(finished(right)!.value) === show(end.value)) return "the mistake doesn't change the answer";
    }
    const line = lineOf({ text });
    const has = (r: RegExp) => r.test(text);
    if (level < 3 && has(/\(/)) return "parentheses come later";
    if (level < 4 && has(/[²³]/)) return "powers come later";
    if (level < 5 && has(/(^|\()−/)) return "starting negatives come later";
    if (level === 2 && has(/[+−]/) && has(/[×÷]/)) return "one rank at a time here";
    if (level === 3 && !has(/\(/)) return "needs parentheses";
    if (level === 4 && !has(/[²³]/)) return "needs a power";
    if (level === 5 && !has(/−/)) return "needs a negative";
    // b − a² has nothing to trip over but the power, so look all the way along, not just at the first tap.
    for (let now: Line = line; now.length > 1;) {
      if (ready(now).some((id) => slipIn(now, id))) return null;
      const t = tap(now, nextAgreed(now));
      if (!t.ok) return "divides by zero";
      now = t.line;
    }
    return "nothing here could go wrong";
  },
});
