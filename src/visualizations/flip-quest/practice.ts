import { answerFor, pick, streamFor, type Answer, type Setting } from "../../core/numberline";
import { definePractice, drawDistinct, evenMix } from "../../core/practice";

/** Predict what happens to the symbol between a and b. */
export type FlipProblem = Setting;
export interface FlipResponse {
  answer: Answer;
}

const WHOLE = [-4, -3, -2, -1, 0, 1, 2, 3, 4];
/** -4, -3.5, … 4 */
const HALVES = Array.from({ length: 17 }, (_, i) => (i - 8) / 2);
const ANSWERS: readonly Answer[] = ["same", "flip", "equal"];

type Case = "positive" | "negative" | "zero" | "add-positive" | "add-negative";
/** What each level asks about. A set shares these out evenly, so tapping one answer throughout can't score well. */
const CASES: Record<number, Case[]> = {
  1: ["positive", "negative"],
  2: ["positive", "negative"],
  3: ["positive", "negative", "zero", "add-negative", "negative", "add-positive"],
};

const show = (v: number) => String(v).replace("-", "−");
const symbol = (s: Setting) => (s.a < s.b ? "<" : ">");
const move = ({ op, k }: Setting) =>
  op === "add" ? `add ${show(k)}` : op === "multiply" ? `multiply by ${show(k)}` : `divide by ${show(k)}`;
const WORDS: Record<Answer, string> = { same: "stays the same", flip: "reverses", equal: "becomes =" };

function mistakeIn({ a, b, op, k }: Setting, given: Answer): string {
  if (op !== "add" && k === 0) return "missed-that-zero-makes-equal";
  if (given === "equal") return "thought-they-became-equal";
  if (given === "same") return "did-not-flip-for-negative";
  if (op === "add") return "flipped-when-adding";
  // Multiplying −3 < 1 by 2: the negative number that matters is the one you multiply by, not one of these.
  return a < 0 || b < 0 ? "flipped-because-a-number-was-negative" : "flipped-for-positive";
}

export default definePractice<FlipProblem, FlipResponse>({
  skills: ["ineq.flip-when-negative"],
  levels: [
    { id: 1, label: "Multiply by whole numbers" },
    { id: 2, label: "Multiply and divide, with halves" },
    { id: 3, label: "Everything: adding and × 0 too" },
  ],
  // The line shows what happens as soon as they answer.
  tries: 1,
  mistakes: {
    "did-not-flip-for-negative": { teacher: "Didn't reverse the symbol for a negative number" },
    "flipped-for-positive": { teacher: "Reversed the symbol for a positive number" },
    "flipped-because-a-number-was-negative": {
      teacher: "Reversed the symbol because a number in the inequality was negative",
    },
    "flipped-when-adding": { teacher: "Reversed the symbol when adding" },
    "missed-that-zero-makes-equal": { teacher: "Missed that multiplying by 0 makes both sides equal" },
    "thought-they-became-equal": { teacher: "Thought the two sides became equal" },
  },

  generate({ seed, level, count }) {
    const rand = streamFor(`practice-flip-${level}`, seed);
    const cases = evenMix(rand, CASES[level] ?? CASES[1], count);
    const values = level === 1 ? WHOLE : HALVES;
    return drawDistinct(count, (i) => {
      const a = pick(rand, values);
      const b = pick(
        rand,
        values.filter((v) => v !== a),
      );
      const kind = cases[i];
      if (kind === "zero") return { a, b, op: "multiply", k: 0 };
      if (kind === "add-positive") return { a, b, op: "add", k: pick(rand, [0.5, 1, 2, 3]) };
      if (kind === "add-negative") return { a, b, op: "add", k: pick(rand, [-0.5, -1, -2, -3]) };
      const op = level > 1 && rand() < 0.5 ? "divide" : "multiply";
      const sizes = level === 1 ? [2, 3] : [0.5, 1.5, 2, 3];
      return { a, b, op, k: kind === "negative" ? -pick(rand, [1, ...sizes]) : pick(rand, sizes) };
    });
  },

  parseResponse(raw) {
    const answer = (raw as Partial<FlipResponse> | null)?.answer;
    return ANSWERS.includes(answer as Answer) ? { answer: answer as Answer } : null;
  },

  check(problem, { answer }) {
    const correct = answer === answerFor(problem);
    return {
      correct,
      skills: ["ineq.flip-when-negative"],
      detail: `Said the symbol ${WORDS[answer]}`,
      ...(correct ? {} : { mistake: mistakeIn(problem, answer) }),
    };
  },

  // One click, but there are two numbers, a symbol and a move to read first.
  quick: () => 3,

  describe: (p) => `${show(p.a)} ${symbol(p)} ${show(p.b)}, ${move(p)}`,
});
