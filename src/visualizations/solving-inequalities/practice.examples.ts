import { parseInequality } from "../../core/algebra";
import { definePracticeExamples } from "../../core/practice";
import type { SolvingProblem } from "../../core/solving";
import { meetsAt, sideAt, solvingExamples } from "../../core/solving/examples";
import practice from "./practice";

/* Checked with ordinary decimals: find where the sides are equal, then try numbers around it. */

const split = (text: string) => {
  const [, left, sign, right] = /^(.*?)(<=|>=|<|>)(.*)$/.exec(text)!;
  return { left, sign, right };
};
function works(text: string, x: number): boolean {
  const { left, sign, right } = split(text);
  const gap = sideAt(left, x) - sideAt(right, x);
  if (Math.abs(gap) < 1e-9) return sign.includes("=");
  return sign.startsWith("<") ? gap < 0 : gap > 0;
}
const edgeOf = (text: string) => {
  const { left, right } = split(text);
  return meetsAt(left, right);
};

/** What a story's own words say, checked against its inequality and the meaning given for the answer. */
function storyProblem({ story, equation, questions, setup }: SolvingProblem): string | null {
  const [, phrase, amount] = /(at least|at most|more than|less than) \$?(\d+)/.exec(story!)!;
  const { sign, right } = split(equation);
  const means = { "at least": ">=", "at most": "<=", "more than": ">", "less than": "<" }[phrase];
  if (sign !== means || Number(right) !== Number(amount)) return "the story says something else";
  for (const n of equation.match(/\d+/g)!) if (!story!.match(/\d+/g)!.includes(n)) return `the story never says ${n}`;
  if (setup && setup.choices.filter((c) => !c.mistake).length !== 1) return "one inequality should fit";
  const answer = questions?.at(-1)!.choices.find((c) => !c.mistake)!.text;
  if (!answer) return null;
  const n = Number(/\d+/.exec(answer)![0]);
  const up = /At least|More|more/.test(answer);
  const includes = !/than/.test(answer);
  const step = /At/.test(answer) ? 1 : 0.01;
  if (works(equation, n) !== includes) return `${answer}: wrong about ${n}`;
  if (works(equation, n + step) !== up || works(equation, n - step) === up) return `${answer}: wrong way`;
  return null;
}

export default definePracticeExamples(
  practice,
  solvingExamples({
    read: parseInequality,

    agrees(equation, end) {
      const x = edgeOf(equation);
      if (end.kind === "all" || end.kind === "none")
        return typeof x === "string" && [-50, 0, 50].every((n) => works(equation, n) === (end.kind === "all"));
      if (end.kind !== "solved" || typeof x === "string") return false;
      const v = end.value.n / end.value.d;
      return (
        Math.abs(v - x) < 1e-6 &&
        works(equation, v - 1) === end.rel!.startsWith("<") &&
        works(equation, v + 1) === end.rel!.startsWith(">") &&
        (end.value.d !== 1 || works(equation, v) === end.rel!.endsWith("="))
      );
    },

    graph(equation) {
      const end = Math.round(Number(edgeOf(equation)));
      return { end, closed: works(equation, end), dir: works(equation, end - 1) ? "left" : "right" };
    },

    misfit(problem, level) {
      const { equation, story, graph, mode } = problem;
      const { left, right } = split(equation);
      const x = edgeOf(equation);
      const special = typeof x === "string";
      if ((level === 8) !== !!story) return "only the last level has stories";
      if (story) return storyProblem(problem);
      if (level !== 7 && special) return "should have a boundary";
      if (!special && !Number.isInteger(Math.round(x * 1e6) / 1e6)) return "the boundary should be a whole number";
      if (!special && Math.abs(x) > 100) return "the boundary is too big";
      if (!!graph !== (!special && (mode === "explore" || mode === "avoid"))) return "graphed at the wrong time";
      const both = /x/.test(left) && /x/.test(right);
      const group = equation.includes("(");
      const over = equation.includes("/");
      const xSide = [left, right].find((s) => /x/.test(s))!.trim();
      const operations = [/^-?\d+x|^-x|\/|- \d+x/.test(xSide), / [+-] /.test(xSide)].filter(Boolean).length;
      switch (level) {
        case 1:
          return !both && !group && operations === 1 && !xSide.startsWith("-") ? null : "should be one positive step";
        case 2:
          return !both && !group && operations === 1 && xSide.startsWith("-") ? null : "should need a negative";
        case 3:
          return !both && !group && operations === 2 ? null : "should take two steps";
        case 4:
          return both && !group && !over ? null : "should have x on both sides, and nothing harder";
        case 5:
          return group && !over ? null : "should have parentheses and no fractions";
        case 6:
          return over ? null : "should have a fraction";
        default:
          return both && group && !over ? null : "should have parentheses and x on both sides";
      }
    },
  }),
);
