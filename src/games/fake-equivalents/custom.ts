/** The teacher's own prompts, typed in the lobby: "2(x + 1) = 2x + 2 | 2x + 1 | 3x ; next prompt = its answer". */
import { equivalent, parseExpr, render, type Expr } from "../../core/math/expr";
import type { Mistake } from "./bank";
import type { RoundPrompt } from "./state";

const MAX_PROMPTS = 10;

export function readCustom(text: string): { prompts: RoundPrompt[]; problems: string[] } {
  const prompts: RoundPrompt[] = [];
  const problems: string[] = [];
  const parts = text
    .split(";")
    .map((p) => p.trim())
    .filter(Boolean);
  parts.slice(0, MAX_PROMPTS).forEach((part, i) => {
    const say = (why: string) => void problems.push(`Your prompt ${i + 1}: ${why}`);
    const [pair, ...wrong] = part.split("|").map((p) => p.trim());
    const sides = pair.split("=");
    if (sides.length !== 2) return say('Write it as "expression = answer".');
    // Any one letter will do. The answer has to use the same one.
    const variable = /\p{L}/u.exec(sides[0])?.[0].toLowerCase() ?? "x";
    if (!/[a-z]/.test(variable)) return say("Use a letter from a to z.");
    const read = (src: string, what: string): Expr | null => {
      const r = parseExpr(src, { variable });
      if (!r.ok) say(`${what}: ${r.error}`);
      return r.ok ? r.expr : null;
    };
    const expression = read(sides[0], "In the expression");
    const answer = expression && read(sides[1], "In the answer");
    if (!expression || !answer) return;
    if (!equivalent(expression, answer)) return say("The answer isn't equal to the expression for every number.");
    if (render(expression).text === render(answer).text) return say("The answer has to be written a different way.");
    const mistakes: Mistake[] = [];
    for (const w of wrong.filter(Boolean)) {
      const e = read(w, `In "${w}"`);
      if (!e) return;
      if (equivalent(e, expression)) return say(`"${w}" is actually equal, so it can't be a mistake.`);
      mistakes.push({
        expr: render(e).text,
        label: "Your teacher saw this one coming",
        why: "Try a number in both expressions to see that they differ.",
      });
    }
    prompts.push({
      id: `custom-${i + 1}`,
      variable,
      expression: render(expression).text,
      answer: render(answer).text,
      category: null,
      mistakes,
    });
  });
  if (parts.length > MAX_PROMPTS) problems.push(`Only the first ${MAX_PROMPTS} of your prompts are used.`);
  return { prompts, problems };
}
