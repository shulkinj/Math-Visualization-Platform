import { parseEquation } from "../../core/algebra";
import { definePracticeExamples } from "../../core/practice";
import { meetsAt, solvingExamples } from "../../core/solving/examples";
import practice from "./practice";

export default definePracticeExamples(
  practice,
  solvingExamples({
    read: parseEquation,

    agrees(equation, end) {
      const [l, r] = equation.split("=");
      const x = meetsAt(l, r);
      if (end.kind !== "solved") return x === (end.kind === "all" ? "always" : "never");
      return Math.abs(end.value.n / end.value.d - Number(x)) < 1e-6;
    },

    misfit({ equation }, level) {
      const [l, r] = equation.split("=");
      const x = meetsAt(l, r);
      const special = typeof x === "string";
      if (level < 6 && special) return "should have one solution";
      if (!special && !Number.isInteger(Math.round(x * 1e6) / 1e6)) return "the answer should be a whole number";
      if (!special && Math.abs(x) > 100) return "the answer is too big";
      if ((equation.match(/\d+/g) ?? []).some((n) => Number(n) > 120)) return "the numbers are too big";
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
  }),
);
