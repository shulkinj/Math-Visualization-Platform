import {
  canonKey,
  codeOf,
  globalOptions,
  itemOptions,
  parseEquation,
  playCode,
  status,
  type Equation,
  type MoveCode,
} from "../../core/algebra";
import { definePracticeExamples } from "../../core/practice";
import practice, { replay, type EquationProblem, type EquationResponse } from "./practice";
import { slipsAt } from "./slips";

/**
 * Finds each answer with ordinary decimals, then solves the equation by clicking, and makes sure they agree.
 * JavaScript works out each side: "2(x + 3)" becomes 2*(x+3).
 */
const sideAt = (side: string, x: number): number =>
  // eslint-disable-next-line no-new-func
  Number(new Function("x", `return ${side.replace(/(\d)\s*([x(])/g, "$1*$2").replace(/-x/g, "-1*x")}`)(x));

function solve(equation: string): number | "none" | "all" {
  const [l, r] = equation.split("=");
  const gap = (x: number) => sideAt(l, x) - sideAt(r, x);
  const slope = gap(1) - gap(0);
  if (Math.abs(slope) < 1e-9) return Math.abs(gap(0)) < 1e-9 ? "all" : "none";
  return -gap(0) / slope;
}

/** The moves a careful student could click: parentheses, like terms, x's to the left, numbers to the right, divide. */
function clicks(equation: string): MoveCode[] {
  const read = parseEquation(equation);
  if (!read.ok) throw new Error(read.error);
  let eq = read.eq;
  const moves: MoveCode[] = [];
  while (status(eq).kind === "solving") {
    if (moves.length > 12) throw new Error(`Too long: ${equation}`);
    const sides = (["left", "right"] as const).flatMap((side) => eq[side].map((item, at) => ({ side, item, at })));
    const on = (found: (typeof sides)[number] | undefined, key: string): MoveCode | null =>
      found && itemOptions(eq, found.side, found.item.id).some((o) => o.key === key)
        ? { do: "item", side: found.side, at: found.at, key }
        : null;
    const kindOn = (side: "left" | "right", kind: "x" | "c") =>
      sides.find((s) => s.side === side && s.item.type === "term" && s.item.kind === kind);
    const move =
      on(
        sides.find((s) => s.item.type === "group"),
        "dist",
      ) ??
      (globalOptions(eq).some((o) => o.key === "combine") ? ({ do: "whole", key: "combine" } as const) : null) ??
      on(kindOn("right", "x"), "across") ??
      on(kindOn("left", "c"), "across") ??
      on(kindOn("left", "x"), "iso");
    if (!move) throw new Error(`Stuck on ${equation}`);
    moves.push(move);
    eq = playCode(eq, move)!.result;
  }
  const end = status(eq);
  const x = solve(equation);
  const same = end.kind === "solved" ? Math.abs(end.value.n / end.value.d - Number(x)) < 1e-6 : end.kind === x;
  if (!same) throw new Error(`Clicking ${equation} ended somewhere other than ${x}`);
  return moves;
}

/** The wrong step, found by its key alone: "sign-not-changed:left:1" names the mistake. */
function spot({ steps }: EquationProblem) {
  const step = steps!.findIndex((s) => s.do === "slip");
  return { step, reason: (steps![step] as { key: string }).key.split(":")[0] };
}

/** The fewest moves, by trying every option from every equation reached. Kept, because it's asked for twice. */
const paths = new Map<string, MoveCode[]>();
function shortest(equation: string): MoveCode[] {
  const known = paths.get(equation);
  if (known) return known;
  const read = parseEquation(equation);
  if (!read.ok) throw new Error(read.error);
  const seen = new Set([canonKey(read.eq)]);
  let reached: { eq: Equation; moves: MoveCode[] }[] = [{ eq: read.eq, moves: [] }];
  for (let depth = 0; depth < 8; depth++) {
    const next: typeof reached = [];
    for (const { eq, moves } of reached) {
      const options = [
        ...globalOptions(eq).map((o) => ({ o, id: null as string | null })),
        ...(["left", "right"] as const).flatMap((s) =>
          eq[s].flatMap((i) => itemOptions(eq, s, i.id).map((o) => ({ o, id: i.id as string | null }))),
        ),
      ];
      for (const { o, id } of options) {
        const { result } = o.run();
        const name = canonKey(result);
        if (seen.has(name)) continue;
        seen.add(name);
        const path = [...moves, codeOf(eq, o.key, id)!];
        if (status(result).kind !== "solving") {
          paths.set(equation, path);
          return path;
        }
        next.push({ eq: result, moves: path });
      }
    }
    reached = next;
  }
  throw new Error(`No short path for ${equation}`);
}

export default definePracticeExamples(practice, {
  solve(problem) {
    if (problem.mode === "spot") return { moves: [], spotted: spot(problem) };
    if (problem.mode === "shortest") return { moves: shortest(problem.equation) };
    const moves = clicks(problem.equation);
    return problem.mode === "avoid"
      ? { moves }
      : { moves, answers: problem.questions!.map((q) => q.choices.findIndex((c) => !c.mistake)) };
  },

  wrong(problem) {
    const { mode, equation, steps, reasons, questions } = problem;
    if (mode === "spot") {
      const right = spot(problem);
      return [
        { response: { moves: [] }, mistake: null },
        ...steps!.flatMap((_, step) =>
          step === right.step
            ? []
            : [{ response: { moves: [], spotted: { ...right, step } }, mistake: "picked-a-correct-step" }],
        ),
        ...reasons!.flatMap((reason) =>
          reason === right.reason
            ? []
            : [{ response: { moves: [], spotted: { ...right, reason } }, mistake: "misnamed-the-mistake" }],
        ),
      ];
    }
    const moves = clicks(equation);
    const impossible: MoveCode = { do: "item", side: "left", at: 9, key: "across" };
    const unfinished: { response: EquationResponse; mistake: string | null }[] = [
      { response: { moves: [] }, mistake: null },
      { response: { moves: moves.slice(0, -1) }, mistake: null },
      { response: { moves: [impossible, ...moves] }, mistake: null },
      { response: { moves: [...moves, impossible] }, mistake: null },
    ];
    if (mode === "explore") {
      const right = questions!.map((q) => q.choices.findIndex((c) => !c.mistake));
      return [
        ...unfinished,
        { response: { moves }, mistake: null },
        { response: { moves: moves.slice(0, -1), answers: right }, mistake: null },
        { response: { moves, answers: [] }, mistake: null },
        { response: { moves, answers: right.slice(0, 1) }, mistake: null },
        { response: { moves, answers: [...right, 0] }, mistake: null },
        // Only the first question answered, and wrongly.
        ...questions![0].choices.flatMap((c, n) =>
          c.mistake ? [{ response: { moves, answers: [n] }, mistake: c.mistake }] : [],
        ),
        ...questions!.flatMap((q, i) =>
          q.choices.flatMap((c, n) =>
            c.mistake
              ? [{ response: { moves, answers: right.map((r, j) => (j === i ? n : r)) }, mistake: c.mistake }]
              : [],
          ),
        ),
      ];
    }
    // Every wrong option, from every equation along the way.
    const slips = replay(equation, moves).flatMap((eq, at) => slipsAt(eq).map((s) => ({ ...s, at })));
    return [
      ...unfinished,
      { response: { moves: [], slip: "nonsense" }, mistake: null },
      ...slips.map((s) => ({ response: { moves: moves.slice(0, s.at), slip: s.key }, mistake: s.mistake })),
      ...(mode === "shortest"
        ? [
            {
              response: {
                moves: [
                  { do: "whole", key: "swap" },
                  { do: "whole", key: "swap" },
                  ...shortest(equation),
                ] as MoveCode[],
              },
              mistake: "not-the-shortest-path",
            },
          ]
        : []),
    ];
  },

  misfit({ equation }, level) {
    const x = solve(equation);
    const special = typeof x === "string";
    if (level < 6 && special) return "should have one solution";
    if (!special && !Number.isInteger(Math.round(x * 1e6) / 1e6)) return "the answer should be a whole number";
    if (!special && Math.abs(x) > 100) return "the answer is too big";
    if ((equation.match(/\d+/g) ?? []).some((n) => Number(n) > 120)) return "the numbers are too big";
    const [l, r] = equation.split("=");
    const both = /x/.test(l) && /x/.test(r);
    const group = equation.includes("(");
    const over = equation.includes("/");
    const oneX = [l, r].find((s) => /x/.test(s))!.trim();
    const operations = [/^-?\d+x|^-x|\/|- \d+x/.test(oneX), / [+-] /.test(oneX)].filter(Boolean).length;
    switch (level) {
      case 1:
        return !both && !group && operations === 1 ? null : "should take one step";
      case 2:
        return !both && !group && operations === 2 ? null : "should take two steps";
      case 3:
        return both && !group && !over ? null : "should have x on both sides, and nothing harder";
      case 4:
        return group && !over ? null : "should have parentheses and no fractions";
      case 5:
        return over ? null : "should have a fraction";
      default:
        return both && group && !over ? null : "should have parentheses and x on both sides";
    }
  },
});
