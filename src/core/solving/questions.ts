import { add, equationTex, evalSide, isStrict, playCode, rat, ratTex, status, type Equation } from "../algebra";
import { pick, shuffle } from "../math/random";
import type { WrongStep } from "./mistakes";
import { looksSame, slipsAt, type Slip } from "./slips";
import { labelOf, nextStep, solveFrom } from "./worked";

/** Questions about solving, for Explore. Each maker returns null when its question doesn't fit. */

export interface Choice {
  text: string;
  /** The mistake this choice shows. The right one has none. */
  mistake?: string;
}
export interface Question {
  text: string;
  choices: Choice[];
}

/** Makes a question about `eq`, whose finished form is `last`. */
export type QuestionMaker = (rand: () => number, eq: Equation, last: Equation) => Question | null;

const $ = (tex: string) => `$${tex}$`;
export const ask = (rand: () => number, text: string, choices: Choice[]): Question => ({
  text,
  choices: shuffle(rand, choices),
});

/** Which first move helps, and keeps both sides equal? */
export function firstMove(rand: () => number, eq: Equation): Question | null {
  const step = nextStep(eq, "both");
  if (step?.do !== "item") return null;
  const wrong = slipsAt(eq).filter((s) => s.side === step.side && s.at === step.at);
  const slip = (id: WrongStep) => wrong.find((s) => s.mistake === id);
  const label = labelOf(eq, step);
  const text = `Which is a good first move for ${$(equationTex(eq))}?`;
  if (step.key === "dist") {
    if (!slip("distributed-to-first-term-only")) return null;
    const by = /\$.*\$/.exec(label)![0];
    return ask(rand, text, [
      { text: `Multiply every term in the parentheses by ${by}` },
      { text: `Multiply only the first term in the parentheses by ${by}`, mistake: "distributed-to-first-term-only" },
      { text: "Take the parentheses away and leave the terms as they are", mistake: "undid-the-wrong-way" },
    ]);
  }
  const half = slip("one-side-only");
  if (!half) return null;
  const other =
    step.key === "both"
      ? {
          text: label.startsWith("Subtract")
            ? label.replace("Subtract", "Add").replace("from", "to")
            : label.replace("Add", "Subtract").replace("to both", "from both"),
          mistake: "undid-the-wrong-way",
        }
      : wrong
          .filter((s) => s.mistake === "subtracted-instead-of-dividing" || s.mistake === "repeated-instead-of-undoing")
          .map((s) => ({ text: s.label, mistake: s.mistake as string }))[0];
  return other ? ask(rand, text, [{ text: label }, { text: half.label, mistake: half.mistake }, other]) : null;
}

/** Which equation has the same solution? */
export function sameSolution(rand: () => number, eq: Equation): Question | null {
  const step = nextStep(eq, "across");
  if (!step) return null;
  const right = playCode(eq, step)!.result;
  const wrong: Slip[] = [];
  for (const s of shuffle(rand, slipsAt(eq)))
    if (wrong.length < 2 && !wrong.some((w) => w.mistake === s.mistake || looksSame(w.result, s.result))) wrong.push(s);
  if (wrong.length < 2) return null;
  return ask(rand, `Which ${eq.rel ? "inequality" : "equation"} has the same solutions as ${$(equationTex(eq))}?`, [
    { text: $(equationTex(right)) },
    ...wrong.map((s) => ({ text: $(equationTex(s.result)), mistake: s.mistake as string })),
  ]);
}

/** What makes it a solution? */
export function whyRight(rand: () => number, eq: Equation, last: Equation): Question | null {
  const end = status(last);
  if (end.kind !== "solved") return null;
  const x = ratTex(end.value);
  const both = ratTex(evalSide(eq.left, end.value));
  return ask(rand, `How can you be sure ${$(`x = ${x}`)} is right?`, [
    { text: `Put ${$(x)} in for $x$ in ${$(equationTex(eq))}. Both sides equal ${$(both)}.` },
    {
      text: `Put ${$(x)} in for $x$ in ${$(equationTex(eq))}. Both sides equal ${$(both === "0" ? "1" : "0")}.`,
      mistake: "misread-a-solution",
    },
    { text: "The last step has $x$ by itself, so it has to be right.", mistake: "misread-a-solution" },
  ]);
}

/** The x's are gone. What does that mean? */
export function whatIsLeft(rand: () => number, eq: Equation, last: Equation): Question | null {
  const end = status(last).kind;
  if (end !== "none" && end !== "all") return null;
  const wrong = "mixed-up-none-and-every";
  return ask(rand, `The $x$'s cancelled out. What does that tell you about ${$(equationTex(eq))}?`, [
    { text: "No number works for $x$", ...(end === "all" && { mistake: wrong }) },
    { text: "Every number works for $x$", ...(end === "none" && { mistake: wrong }) },
    { text: "The answer is $x = 0$", mistake: "gave-a-number-when-x-cancels" },
  ]);
}

/* ---------------------------------------------------------------- only for inequalities */

const words = {
  "<": "less than",
  ">": "greater than",
  "<=": "less than or equal to",
  ">=": "greater than or equal to",
};

/** Which number is a solution? The boundary is always one of the choices, because that's what students miss. */
export function whichWorks(rand: () => number, eq: Equation, last: Equation): Question | null {
  const end = status(last);
  if (end.kind !== "solved" || !end.rel) return null;
  const { value, rel } = end;
  const into = rel.startsWith("<") ? -1 : 1;
  const away = (n: number) => $(ratTex(add(value, rat(n))));
  const outside = { text: away(-into * pick(rand, [1, 2])), mistake: "tested-a-number-wrongly" };
  return ask(
    rand,
    `Which of these numbers makes ${$(equationTex(eq))} true?`,
    isStrict(rel)
      ? [{ text: away(into * pick(rand, [1, 2, 3])) }, { text: away(0), mistake: "missed-the-boundary" }, outside]
      : [{ text: away(0) }, outside, { text: away(-into * pick(rand, [3, 4])), mistake: "tested-a-number-wrongly" }],
  );
}

/** How many solutions are there? */
export function howMany(rand: () => number, eq: Equation, last: Equation): Question | null {
  const end = status(last);
  if (end.kind !== "solved" || !end.rel) return null;
  const v = $(ratTex(end.value));
  return ask(rand, `Which numbers make ${$(equationTex(eq))} true?`, [
    { text: `Every number ${words[end.rel]} ${v}, with fractions and decimals too` },
    { text: `Only the whole numbers ${words[end.rel]} ${v}`, mistake: "only-whole-numbers" },
    { text: `Only ${v}`, mistake: "gave-one-answer" },
  ]);
}

/** When did the sign have to turn around? Only asked when it did. */
export function whenItTurns(rand: () => number, eq: Equation): Question | null {
  const by = turnsAt(eq);
  if (!by) return null;
  return ask(rand, `When you solve ${$(equationTex(eq))}, why might the sign have to turn around?`, [
    { text: `Because you ${by}` },
    { text: "Because you add or subtract a term on both sides", mistake: "flipped-without-reason" },
    { text: "It never does. Doing the same thing to both sides keeps the sign.", mistake: "kept-sign-direction" },
  ]);
}

/** "divide both sides by $-2$", if solving it the usual way does that. */
function turnsAt(eq: Equation): string | null {
  let now = eq;
  for (const step of solveFrom(eq, "across") ?? []) {
    const next = playCode(now, step)!.result;
    if (step.do === "item" && step.key === "iso" && now.rel !== next.rel) {
      const label = labelOf(now, step);
      return label[0].toLowerCase() + label.slice(1);
    }
    now = next;
  }
  return null;
}
