import { parseInequality, type Order } from "../../core/algebra";
import { pick, shuffle } from "../../core/math/random";
import {
  answerOf,
  buildSides,
  firstMove,
  howMany,
  INEQUALITY_MISTAKES,
  sameSolution,
  solvingPractice,
  whatIsLeft,
  whenItTurns,
  whichWorks,
  type Shape as Sides,
} from "../../core/solving";
import { STORIES, storyFor, type StoryName } from "./stories";

type Shape = Exclude<Sides, "none" | "all"> | "minus-times-x" | "minus-over" | "never" | "always" | StoryName;

const ORDERS: Order[] = ["<", ">", "<=", ">="];
const TURNED: Record<Order, Order> = { "<": ">", ">": "<", "<=": ">=", ">=": "<=" };
const isStory = (shape: Shape): shape is StoryName => (STORIES as readonly string[]).includes(shape);

/** Both sides, which are equal where the solutions start or stop, and the sign between them. */
function build(rand: () => number, shape: Exclude<Shape, StoryName>): [string, Order, string] | null {
  const rel = pick(rand, ORDERS);
  const whole = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
  switch (shape) {
    case "minus-times-x":
    case "minus-over": {
      const x = whole(1, 10) * (rand() < 0.5 ? -1 : 1);
      const a = whole(2, 9);
      return shape === "minus-over" ? [`-x/${a}`, rel, `${x}`] : [`-${a}x`, rel, `${-a * x}`];
    }
    case "never":
    case "always": {
      const sides = buildSides(rand, rand() < 0.25 ? "all" : "none")!;
      const read = parseInequality(sides.join(rel));
      if (!read.ok) return null;
      return answerOf(read.eq) === (shape === "always" ? "all" : "none") ? [sides[0], rel, sides[1]] : null;
    }
    default: {
      const sides = buildSides(rand, shape);
      // A negative in front of x has its own level.
      if (!sides || (shape === "times" && sides[0].startsWith("-"))) return null;
      return [sides[0], rel, sides[1]];
    }
  }
}

export default solvingPractice<Shape>({
  name: "inequalities",
  read: parseInequality,
  levels: [
    { id: 1, label: "One step", skill: "ineq.one-step", shapes: ["add", "times", "over"] },
    {
      id: 2,
      label: "Dividing by a negative",
      skill: "ineq.flip-when-negative",
      also: ["ineq.one-step"],
      shapes: ["minus-times-x", "minus-over"],
    },
    {
      id: 3,
      label: "Two steps",
      skill: "ineq.multi-step",
      shapes: ["times-add", "minus-times", "like", "over-add"],
    },
    { id: 4, label: "x on both sides", skill: "ineq.multi-step", shapes: ["both"] },
    { id: 5, label: "Parentheses", skill: "ineq.multi-step", shapes: ["group", "group-both"] },
    {
      id: 6,
      label: "Fractions",
      skill: "ineq.multi-step",
      shapes: ["group-over", "group-over-both", "part-of-x"],
    },
    { id: 7, label: "Never true, or always?", skill: "ineq.special-cases", shapes: ["never", "always", "ordinary"] },
    { id: 8, label: "Stories", skill: "ineq.stories", also: ["ineq.multi-step"], shapes: STORIES },
  ],
  mistakes: INEQUALITY_MISTAKES,
  explainSkill: "ineq.explain-steps",
  graphSkill: "ineq.graph",
  evidence: {
    "kept-sign-direction": "ineq.flip-when-negative",
    "flipped-without-reason": "ineq.flip-when-negative",
    "swapped-without-reversing": "ineq.flip-when-negative",
    "graphed-the-wrong-number": "ineq.graph",
    "shaded-the-wrong-way": "ineq.graph",
    "mixed-up-open-and-closed": "ineq.graph",
    "tested-a-number-wrongly": "ineq.explain-steps",
    "missed-the-boundary": "ineq.explain-steps",
    "gave-one-answer": "ineq.explain-steps",
    "only-whole-numbers": "ineq.explain-steps",
    "story-sign-backwards": "ineq.stories",
    "story-mixed-up-numbers": "ineq.stories",
    "story-exact-amount": "ineq.stories",
    "story-just-outside": "ineq.stories",
  },

  make(rand, shape) {
    if (isStory(shape)) return storyFor(rand, shape);
    const built = build(rand, shape);
    if (!built) return null;
    const [left, rel, right] = built;
    const equation = rand() < 0.25 ? `${right} ${TURNED[rel]} ${left}` : `${left} ${rel} ${right}`;
    return /\d{3}/.test(equation) ? null : { equation }; // keep it to mental arithmetic
  },

  ask(rand, eq, last, draft) {
    const must = draft.mustAsk ?? whatIsLeft(rand, eq, last) ?? whenItTurns(rand, eq);
    const rest = shuffle(rand, [firstMove, sameSolution, whichWorks, howMany]).flatMap(
      (make) => make(rand, eq, last) ?? [],
    );
    const questions = [...rest.slice(0, must ? 1 : 2), ...(must ? [must] : [])];
    return questions.length === 2 ? questions : null;
  },
});
