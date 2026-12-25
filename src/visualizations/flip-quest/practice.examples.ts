import { definePracticeExamples } from "../../core/practice";
import type { Answer } from "../../core/numberline";
import practice, { type FlipProblem } from "./practice";

/** Worked out from the sign alone, without moving any numbers. */
const right = ({ op, k }: FlipProblem): Answer => (op === "add" || k > 0 ? "same" : k === 0 ? "equal" : "flip");

export default definePracticeExamples(practice, {
  solve: (p) => ({ answer: right(p) }),

  wrong(p) {
    const is = (answer: Answer, mistake: string) => ({ response: { answer }, mistake });
    if (right(p) === "equal")
      return [is("same", "missed-that-zero-makes-equal"), is("flip", "missed-that-zero-makes-equal")];
    const equal = is("equal", "thought-they-became-equal");
    if (right(p) === "flip") return [is("same", "did-not-flip-for-negative"), equal];
    if (p.op === "add") return [is("flip", "flipped-when-adding"), equal];
    const negative = Math.min(p.a, p.b) < 0;
    return [is("flip", negative ? "flipped-because-a-number-was-negative" : "flipped-for-positive"), equal];
  },

  misfit(p, level) {
    if (p.a === p.b) return "starts out equal";
    if (p.op === "divide" && p.k === 0) return "divides by 0";
    if (p.op === "multiply" && p.k === 1) return "changes nothing";
    if (Math.max(Math.abs(p.a), Math.abs(p.b)) > 4) return "off the line";
    if (level === 1 && ![p.a, p.b, p.k].every(Number.isInteger)) return "needs whole numbers";
    if (level === 1 && p.op !== "multiply") return "only multiplying here";
    if (level < 3 && (p.op === "add" || p.k === 0)) return "adding and 0 come later";
    return null;
  },
});
