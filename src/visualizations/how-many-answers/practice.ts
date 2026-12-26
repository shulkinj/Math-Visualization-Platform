import { pick, shuffle, streamFor } from "../../core/math/random";
import { definePractice, drawDistinct, evenMix, type SkillId } from "../../core/practice";
import {
  agreed,
  finished,
  keepsMeaning,
  nextAgreed,
  read,
  ready,
  show,
  tap,
  writeLine,
  type Item,
  type Line,
} from "./logic";

export type OrderMode = "spot" | "avoid";

/** Work an expression out in the agreed order, or find the step where someone else didn't. */
export interface OrderProblem {
  mode: OrderMode;
  text: string;
  /** Spot the mistake: the signs someone worked out, in order. One of them was too early. */
  taps?: number[];
  /** Spot the mistake: what might have gone wrong. */
  reasons?: Reason[];
}
/** `taps` in one mode, `spotted` in the other. */
export interface OrderResponse {
  /** The signs tapped, in order, by their places in the expression. */
  taps?: number[];
  /** Which step was wrong, from 0, and why. */
  spotted?: { step: number; reason: Reason };
}

/** Signs used too early, and what each is called as a choice. */
const SLIPS = {
  "added-before-multiplying": "Added or subtracted before multiplying or dividing",
  "right-before-left": "Didn't go left to right",
  "power-took-too-much": "Used a number before working out its power",
  "negative-before-power": "Put the negative inside the power",
  "negative-took-too-much": "Made more than the first number negative",
} as const;
type Slip = keyof typeof SLIPS;
/** The last one is only ever a wrong choice, so students have to check the arithmetic too. */
export const REASONS = { ...SLIPS, "wrong-arithmetic": "Got the arithmetic wrong" } as const;
export type Reason = keyof typeof REASONS;

/** Everything true to say about a sign that was used too early, the best first. The signs just past its numbers tell. */
function slipsAt(line: Line, id: number): Slip[] {
  const at = line.findIndex((x) => x.id === id);
  const item = line[at];
  if (item.kind === "neg") return ["negative-before-power"];
  const before: Item | undefined = line[at - 2];
  const after: Item | undefined = line[at + 2];
  const times = (x?: Item) => x?.kind === "two" && (x.sign === "×" || x.sign === "÷");
  const out: Slip[] = [];
  if (after?.kind === "pow") out.push("power-took-too-much");
  if (!times(item) && (times(before) || times(after))) out.push("added-before-multiplying");
  if (before?.kind === "neg" && !times(item)) out.push("negative-took-too-much");
  if (before?.kind === "two" && (times(item) ? before.sign === "÷" : before.sign === "−"))
    out.push("right-before-left");
  return out;
}

/** What each level can look like. a to d are numbers, and * stands for × or ÷ where the level allows it. */
const SHAPES: Record<number, readonly string[]> = {
  1: ["a + b × c", "a − b × c", "a + b × c − d", "a + b × c + d", "a × b + c × d", "a + b ÷ c", "a × b − c × d"],
  2: ["a − b − c", "a − b + c", "a ÷ b × c", "a ÷ b ÷ c", "a − b + c − d", "a − b − c + d"],
  3: ["a × (b + c × d)", "(a + b × c) ÷ d", "a − (b − c − d)", "a + b × (c − d)", "a − b × (c + d)", "(a − b − c) × d"],
  4: ["a × b²", "a + b²", "a − b²", "a + b × c²", "a × b² − c", "a + b³", "(a + b × c)²"],
  5: ["−a²", "−a + b", "−a² + b", "b − a²", "−a + b × c", "−a × b²", "(−a)² − b²"],
  6: ["a − b × c² + d", "−a² + b × c", "a × (b − c − d)²", "a ÷ b × c²", "a − (b + c²) × d", "−a² − b − c"],
};

const skillsIn = (text: string): SkillId[] => {
  const skills: SkillId[] = [];
  if (/ [+−×÷] .* [+−×÷] /.test(text)) skills.push("order.operations");
  if (/\(/.test(text)) skills.push("order.parentheses");
  if (/[²³]/.test(text)) skills.push("order.powers");
  if (/(^|\()−/.test(text)) skills.push("order.negatives");
  return skills;
};

const lineOf = (text: string): Line => {
  const r = read(text);
  if (!r.ok) throw new Error(r.error);
  return r.line;
};

/** Works it out in the agreed order, or null unless every number along the way is whole and easy to read. */
function tidy(start: Line): boolean {
  const end = agreed(start);
  if (!end || end.value.d !== 1 || Math.abs(end.value.n) > 150) return false;
  // Every allowed order, so no student meets a fraction by going a different way.
  const go = (line: Line): boolean =>
    finished(line) !== null ||
    ready(line)
      .filter((id) => keepsMeaning(line, id))
      .every((id) => {
        const t = tap(line, id);
        return t.ok && t.made.value.d === 1 && Math.abs(t.made.value.n) <= 150 && go(t.line);
      });
  return go(start);
}

/** Plays the taps. Stops at the first one that changes what the expression means. */
function play(text: string, taps: readonly number[]) {
  const start = lineOf(text);
  let line = start;
  for (const id of taps) {
    if (!keepsMeaning(line, id))
      return { line, slip: ready(line).includes(id) ? id : null, junk: !ready(line).includes(id) };
    const t = tap(line, id);
    if (!t.ok) return { line, slip: null, junk: true };
    line = t.line;
  }
  return { line, slip: null, junk: false };
}

export interface Step {
  /** "2 + 3 = 5" */
  said: string;
  /** The line it leaves. */
  leaves: string;
  slip: boolean;
}

/** A worked solution, step by step. Working out a starting negative on time changes nothing on paper, so it's left out. */
export function stepsOf(text: string, taps: readonly number[]): Step[] {
  let line = lineOf(text);
  const steps: Step[] = [];
  for (const id of taps) {
    const t = tap(line, id);
    if (!t.ok) throw new Error(`Can't work out ${text} that way`);
    const slip = !keepsMeaning(line, id);
    const leaves = writeLine(t.line);
    const [first, second] = t.from;
    const said =
      first.kind === "neg" && second.kind === "value"
        ? `Make ${show(second.value)} negative: ${show(t.made.value)}`
        : `${writeLine(t.from).trim()} = ${show(t.made.value)}`;
    if (slip || leaves !== writeLine(line)) steps.push({ said, leaves, slip });
    line = t.line;
  }
  return steps;
}

/**
 * Every way to work it out with exactly one sign used too early, and the agreed order otherwise. Leaves out awkward
 * numbers, unless `any`.
 */
function slippedWays(text: string, any = false): { taps: number[]; at: Line; id: number }[] {
  const out: { taps: number[]; at: Line; id: number }[] = [];
  const right = agreed(lineOf(text));
  const go = (line: Line, before: number[]) => {
    if (finished(line)) return;
    for (const id of ready(line)) {
      if (keepsMeaning(line, id)) continue;
      const taps = [...before, id];
      let t = tap(line, id);
      let tidy = true;
      while (t.ok) {
        tidy &&= t.made.value.d === 1 && Math.abs(t.made.value.n) <= 400;
        const end = finished(t.line);
        if (end) {
          // A slip that happens to give the right answer would be a trick question.
          if (any || (tidy && right && show(end.value) !== show(right.value))) out.push({ taps, at: line, id });
          break;
        }
        const next = nextAgreed(t.line);
        taps.push(next);
        t = tap(t.line, next);
      }
    }
    const next = nextAgreed(line);
    const t = tap(line, next);
    if (t.ok) go(t.line, [...before, next]);
  };
  go(lineOf(text), []);
  return out;
}

type Place = "first" | "later";
/** Where the wrong step comes, or null if there's only one step to choose from. */
const placeOf = (text: string, taps: readonly number[]): Place | null => {
  const steps = stepsOf(text, taps);
  return steps.length < 2 ? null : steps[0].slip ? "first" : "later";
};
/** The shapes that can go wrong in each place. That depends on their signs, so any numbers will do to find out. */
const shapesFor = (shapes: readonly string[], place: Place) =>
  shapes.filter((shape) => {
    const text = shape.replace(/[a-d]/g, (x) => String({ a: 11, b: 7, c: 5, d: 3 }[x]));
    return slippedWays(text, true).some(({ taps }) => placeOf(text, taps) === place);
  });

/** Three choices for what went wrong, of which only one is true. Null if there aren't enough false ones. */
function reasonsFor(rand: () => number, text: string, line: Line, id: number): Reason[] | null {
  const [slip, ...alsoTrue] = slipsAt(line, id);
  const firstSign = line.find((x) => x.kind === "two" || x.kind === "neg" || x.kind === "pow")!.id;
  const arguable = new Set<Reason>([slip, ...alsoTrue]);
  if (id !== firstSign) arguable.add("right-before-left"); // they did start somewhere else
  if (slip === "power-took-too-much") arguable.add("added-before-multiplying"); // a power is multiplying
  if (slip === "negative-before-power") arguable.add("power-took-too-much");
  if (slip === "right-before-left") arguable.add("negative-took-too-much"); // 9 − 5 + 2 as 9 − 7
  const fits = (r: Reason) =>
    !arguable.has(r) && (!/power/.test(r) || /[²³]/.test(text)) && (!/negative/.test(r) || /(^|\()−/.test(text));
  const real = shuffle(rand, Object.keys(SLIPS) as Slip[]).filter(fits);
  const others: Reason[] = [...real, "wrong-arithmetic" as const].slice(0, 2);
  return others.length < 2 ? null : shuffle(rand, [slip, ...others]);
}

const signText = (line: Line, id: number) => {
  const x = line.find((i) => i.id === id)!;
  return x.kind === "two" ? x.sign : x.kind === "neg" ? "the negative sign" : "the power";
};

export default definePractice<OrderProblem, OrderResponse>({
  skills: ["order.operations", "order.parentheses", "order.powers", "order.negatives"],
  levels: [
    { id: 1, label: "Adding and multiplying" },
    { id: 2, label: "Left to right" },
    { id: 3, label: "Parentheses" },
    { id: 4, label: "Powers" },
    { id: 5, label: "Powers and negatives" },
    { id: 6, label: "Everything" },
  ],
  modes: [
    {
      id: "spot",
      label: "Spot the mistake",
      about: "Watch someone work it out with one step too early. Find that step, and say what went wrong.",
    },
    {
      id: "avoid",
      label: "Avoid the mistake",
      about: "Work it out by tapping the signs in the agreed order. A sign used too early counts as a try.",
    },
  ],
  tries: null,
  mistakes: {
    "added-before-multiplying": {
      teacher: "Added or subtracted before multiplying or dividing",
      student: "One of those numbers belongs to a × or ÷ first.",
    },
    "right-before-left": {
      teacher: "Didn't go left to right with signs of the same rank",
      student: "These signs are equally strong. Which side do we start from?",
    },
    "power-took-too-much": {
      teacher: "Used a number before its power was worked out",
      student: "The little number belongs only to what it's touching.",
    },
    "negative-before-power": {
      teacher: "Read −a² as (−a)²",
      student: "Without parentheses, the power doesn't include the negative sign.",
    },
    "negative-took-too-much": {
      teacher: "Applied a starting negative to more than its own number",
      student: "How much does that negative sign belong to?",
    },
    "picked-a-correct-step": {
      teacher: "Picked a correct step as the mistake",
      student: "That step is fine. For each step, ask: did anything have to come first?",
    },
    "misnamed-the-mistake": {
      teacher: "Found the wrong step, but not what went wrong",
      student: "You found the right step. Look again at what should have come first.",
    },
  },

  generate({ seed, level, count, mode: asked }) {
    const mode: OrderMode = asked === "avoid" ? "avoid" : "spot";
    const rand = streamFor(`practice-order-${mode}-${level}`, seed);
    const shapes = SHAPES[level] ?? SHAPES[1];
    // Shared out evenly, so "it's always the first step" can't score well.
    const places = evenMix(rand, ["first", "later"] as const, count);
    const able = mode === "spot" && { first: shapesFor(shapes, "first"), later: shapesFor(shapes, "later") };
    const fill = (shape: string, i: number): OrderProblem | null => {
      const text = shape.replace(/([a-d])(²|³)?/g, (_, _letter, power = "") => {
        // Dividing needs bigger numbers to come out whole.
        const top = power === "³" ? 3 : power ? 6 : shape.includes("÷") ? 24 : shape.includes("×") ? 9 : 15;
        return `${2 + Math.floor(rand() * (top - 1))}${power}`;
      });
      if (mode === "avoid") return tidy(lineOf(text)) ? { mode, text } : null;
      const ways = slippedWays(text).filter(({ taps }) => placeOf(text, taps) === places[i]);
      if (ways.length === 0) return null;
      const { taps, at, id } = pick(rand, ways);
      const reasons = reasonsFor(rand, text, at, id);
      return reasons && { mode, text, taps, reasons };
    };
    return drawDistinct(count, (i) => {
      // Stay with a shape for a while, or the ones that rarely come out whole, such as a ÷ b × c, would hardly appear.
      const shape = pick(rand, able ? able[places[i]] : shapes);
      for (let tries = 0; tries < 60; tries++) {
        const problem = fill(shape, i);
        if (problem) return problem;
      }
      return null;
    });
  },

  parseResponse(raw) {
    const { taps, spotted } = (raw ?? {}) as Record<string, unknown>;
    if (spotted !== undefined && taps === undefined) {
      const { step, reason } = (spotted ?? {}) as Record<string, unknown>;
      if (!Number.isInteger(step) || (step as number) < 0 || (step as number) > 12) return null;
      if (typeof reason !== "string" || !Object.hasOwn(REASONS, reason)) return null;
      return { spotted: { step: step as number, reason: reason as Reason } };
    }
    if (spotted !== undefined || !Array.isArray(taps) || taps.length === 0 || taps.length > 12) return null;
    return taps.every((t) => Number.isInteger(t) && t >= 0 && t < 40) ? { taps: [...taps] } : null;
  },

  check(problem, { taps, spotted }) {
    const skills = skillsIn(problem.text);
    if (problem.mode === "spot") {
      if (!spotted) return { correct: false, skills, detail: "Didn't finish" };
      const detail = `Step ${spotted.step + 1}: “${REASONS[spotted.reason]}”`;
      const { step, reason } = mistakeIn(problem);
      if (spotted.step !== step) return { correct: false, skills, detail, mistake: "picked-a-correct-step" };
      if (spotted.reason !== reason) return { correct: false, skills, detail, mistake: "misnamed-the-mistake" };
      return { correct: true, skills, detail };
    }
    const { line, slip, junk } = play(problem.text, taps ?? []);
    if (slip !== null)
      return {
        correct: false,
        skills,
        mistake: slipsAt(line, slip)[0],
        detail: `Tapped ${signText(line, slip)} too early`,
      };
    const done = junk ? null : finished(line);
    return done
      ? { correct: true, skills, detail: `Got ${show(done.value)}` }
      : { correct: false, skills, detail: "Didn't finish" };
  },

  quick({ mode, text }, correct) {
    // Even after skipping to the end, there are steps to read and two choices to make.
    if (mode === "spot") return 6;
    // A tap for each sign. A wrong first answer can be a single tap.
    return correct ? 2 + lineOf(text).filter((x) => ["two", "neg", "pow"].includes(x.kind)).length : 2;
  },

  describe: (p) =>
    p.mode === "spot"
      ? `${p.text}, worked out as ${stepsOf(p.text, p.taps!)
          .map((s) => s.leaves)
          .join(", then ")}`
      : p.text,
});

/** What the page needs to know to play a worked solution. */
export function mistakeIn(problem: OrderProblem): { step: number; reason: Reason } {
  const { line, slip } = play(problem.text, problem.taps!);
  return { step: stepsOf(problem.text, problem.taps!).findIndex((s) => s.slip), reason: slipsAt(line, slip!)[0] };
}
