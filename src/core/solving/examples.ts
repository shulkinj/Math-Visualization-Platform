import {
  canonKey,
  codeOf,
  equationTex,
  globalOptions,
  itemOptions,
  playCode,
  status,
  type Equation,
  type MoveCode,
  type ParseResult,
  type Status,
} from "../algebra";
import type { PracticeExamples } from "../practice";
import { replay, type Graph, type SolvingProblem, type SolvingResponse } from "./practice";
import { slipsAt } from "./slips";

/* Right and wrong answers for solving practice, worked out by clicking. Only tests load this. */

interface How {
  read: (text: string) => ParseResult;
  /** Whether an ending is right, worked out without the algebra tools. */
  agrees: (equation: string, end: Status) => boolean;
  /** The right graph, worked out the same way. */
  graph?: (equation: string) => Graph;
  misfit: (problem: SolvingProblem, level: number) => string | null;
}

const opened = (read: How["read"], text: string): Equation => {
  const r = read(text);
  if (!r.ok) throw new Error(r.error);
  return r.eq;
};

/** Works out one side with ordinary decimals. JavaScript does it: "2(x + 3)" becomes 2*(x+3). */
export const sideAt = (side: string, x: number): number =>
  // eslint-disable-next-line no-new-func
  Number(new Function("x", `return ${side.replace(/(\d)\s*([x(])/g, "$1*$2").replace(/-x/g, "-1*x")}`)(x));

/** Where the two sides are equal. */
export function meetsAt(l: string, r: string): number | "never" | "always" {
  const gap = (x: number) => sideAt(l, x) - sideAt(r, x);
  const slope = gap(1) - gap(0);
  if (Math.abs(slope) < 1e-9) return Math.abs(gap(0)) < 1e-9 ? "always" : "never";
  return -gap(0) / slope;
}

/** The moves a careful student could click: parentheses, like terms, x's to the left, numbers to the right, divide. */
function clicks(equation: string, { read, agrees }: How): MoveCode[] {
  let eq = opened(read, equation);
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
  if (!agrees(equation, end)) throw new Error(`Clicking ${equation} ended somewhere unexpected`);
  return moves;
}

/** The wrong step, found by its key alone: "sign-not-changed:left:1" names the mistake. */
function spot({ steps }: SolvingProblem) {
  const step = steps!.findIndex((s) => s.do === "slip");
  return { step, reason: (steps![step] as { key: string }).key.split(":")[0] };
}

/** The fewest moves, by trying every option from every equation reached. Kept, because it's asked for twice. */
const paths = new Map<string, MoveCode[]>();
function shortest(equation: string, read: How["read"]): MoveCode[] {
  const known = paths.get(equation);
  if (known) return known;
  const start = opened(read, equation);
  const seen = new Set([canonKey(start)]);
  let reached: { eq: Equation; moves: MoveCode[] }[] = [{ eq: start, moves: [] }];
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

export function solvingExamples(how: How): PracticeExamples<SolvingProblem, SolvingResponse> {
  const { read } = how;
  /** Everything but the moves. */
  const extra = ({ setup, graph, equation }: SolvingProblem) => ({
    ...(setup && { setup: setup.choices.findIndex((c) => !c.mistake) }),
    ...(graph && { graph: how.graph!(equation) }),
  });
  return {
    solve(problem) {
      if (problem.mode === "spot") return { moves: [], spotted: spot(problem) };
      const more = extra(problem);
      if (problem.mode === "shortest") {
        const moves = shortest(problem.equation, read);
        // The checker accepts anything this short or shorter, so a number that's too big would go unnoticed.
        if (moves.length !== problem.fewest)
          throw new Error(`${problem.equation} takes ${moves.length} moves, not ${problem.fewest}`);
        return { ...more, moves };
      }
      const moves = clicks(problem.equation, how);
      return problem.mode === "avoid"
        ? { ...more, moves }
        : { ...more, moves, answers: problem.questions!.map((q) => q.choices.findIndex((c) => !c.mistake)) };
    },

    wrong(problem) {
      const { mode, equation, steps, reasons, questions, setup } = problem;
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
      const moves = clicks(equation, how);
      const more = extra(problem);
      const right = { moves, ...more };
      const impossible: MoveCode = { do: "item", side: "left", at: 9, key: "across" };
      const unfinished: { response: SolvingResponse; mistake: string | null }[] = [
        { response: { ...more, moves: [] }, mistake: null },
        { response: { ...more, moves: moves.slice(0, -1) }, mistake: null },
        { response: { ...more, moves: [impossible, ...moves] }, mistake: null },
        { response: { ...more, moves: [...moves, impossible] }, mistake: null },
      ];
      if (setup) {
        unfinished.push({ response: { ...right, setup: undefined }, mistake: null });
        setup.choices.forEach((c, n) => {
          if (c.mistake) unfinished.push({ response: { moves: [], setup: n }, mistake: c.mistake });
        });
      }
      if (more.graph) {
        const { graph } = more;
        const graphs: [Graph | undefined, string | null][] = [
          [undefined, null],
          [{ ...graph, end: graph.end + 1 }, "graphed-the-wrong-number"],
          [{ ...graph, dir: graph.dir === "left" ? "right" : "left" }, "shaded-the-wrong-way"],
          [{ ...graph, closed: !graph.closed }, "mixed-up-open-and-closed"],
        ];
        for (const [g, mistake] of graphs) unfinished.push({ response: { ...right, graph: g }, mistake });
      }
      if (mode === "explore") {
        const answers = questions!.map((q) => q.choices.findIndex((c) => !c.mistake));
        return [
          ...unfinished,
          { response: right, mistake: null },
          { response: { ...right, moves: moves.slice(0, -1), answers }, mistake: null },
          { response: { ...right, answers: [] }, mistake: null },
          { response: { ...right, answers: answers.slice(0, 1) }, mistake: null },
          { response: { ...right, answers: [...answers, 0] }, mistake: null },
          // Only the first question answered, and wrongly.
          ...questions![0].choices.flatMap((c, n) =>
            c.mistake ? [{ response: { ...right, answers: [n] }, mistake: c.mistake }] : [],
          ),
          ...questions!.flatMap((q, i) =>
            q.choices.flatMap((c, n) =>
              c.mistake
                ? [{ response: { ...right, answers: answers.map((r, j) => (j === i ? n : r)) }, mistake: c.mistake }]
                : [],
            ),
          ),
        ];
      }
      // Every wrong option, from every equation along the way.
      const slips = replay((t) => opened(read, t), equation, moves).flatMap((eq, at) =>
        slipsAt(eq).map((s) => ({ ...s, at })),
      );
      return [
        ...unfinished,
        { response: { ...more, moves: [], slip: "nonsense" }, mistake: null },
        ...slips.map((s) => ({
          response: { setup: more.setup, moves: moves.slice(0, s.at), slip: s.key },
          mistake: s.mistake,
        })),
      ];
    },

    // Doubling both sides and halving them again, twice, where that comes back to the same equation.
    long(problem) {
      if (problem.mode === "spot") return null;
      const there: MoveCode = { do: "scale", op: "mul", n: 2, d: 1 };
      const back: MoveCode = { do: "scale", op: "div", n: 2, d: 1 };
      const start = opened(read, problem.equation);
      const doubled = playCode(start, there)?.result;
      const again = doubled && status(doubled).kind === "solving" ? playCode(doubled, back)?.result : undefined;
      if (!again || equationTex(again) !== equationTex(start)) return null;
      const { moves, ...rest } = this.solve(problem);
      return { ...rest, moves: [there, back, there, back, ...moves] };
    },

    misfit: how.misfit,
  };
}
