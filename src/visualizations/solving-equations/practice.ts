import { parseEquation, type MoveCode } from "../../core/algebra";
import { shuffle } from "../../core/math/random";
import {
  buildSides,
  EQUATION_MISTAKES,
  firstMove,
  replay as replayFrom,
  sameSolution,
  solvingPractice,
  whatIsLeft,
  whyRight,
  type Shape,
} from "../../core/solving";

export default solvingPractice<Shape>({
  name: "equations",
  read: parseEquation,
  levels: [
    { id: 1, label: "One step", skill: "eq.one-step", shapes: ["add", "times", "over"] },
    { id: 2, label: "Two steps", skill: "eq.two-step", shapes: ["times-add", "minus-times", "like", "over-add"] },
    { id: 3, label: "x on both sides", skill: "eq.both-sides", shapes: ["both"] },
    { id: 4, label: "Parentheses", skill: "eq.parentheses", shapes: ["group", "group-both"] },
    { id: 5, label: "Fractions", skill: "eq.fractions", shapes: ["group-over", "group-over-both", "part-of-x"] },
    { id: 6, label: "No solution, or every number?", skill: "eq.special-cases", shapes: ["none", "all", "ordinary"] },
  ],
  mistakes: EQUATION_MISTAKES,
  explainSkill: "eq.explain-steps",

  make(rand, shape) {
    const sides = buildSides(rand, shape);
    if (!sides) return null;
    const equation = (rand() < 0.25 ? [sides[1], sides[0]] : sides).join(" = ");
    return /\d{3}/.test(equation) ? null : { equation }; // keep it to mental arithmetic
  },

  ask(rand, eq, last) {
    const must = whatIsLeft(rand, eq, last);
    const rest = shuffle(rand, [firstMove, sameSolution, whyRight]).flatMap((make) => make(rand, eq, last) ?? []);
    const questions = [...rest.slice(0, must ? 1 : 2), ...(must ? [must] : [])];
    return questions.length === 2 ? questions : null;
  },
});

const read = (text: string) => {
  const r = parseEquation(text);
  if (!r.ok) throw new Error(r.error);
  return r.eq;
};
/** Every equation along a student's saved moves. */
export const replay = (equation: string, moves: MoveCode[]) => replayFrom(read, equation, moves);
