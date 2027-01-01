import { givenCount, letterOf, type Step } from "../../core/constructions";
import type { ReviewProblem } from "./practice";
import { startOf } from "./work";

/* What the words for every level need: letters, widths and what circles are called. */

export const wide = (letters: readonly string[]) => letters.join(" to ");

export function talk({ task, points, steps }: ReviewProblem) {
  const start = startOf(task, points);
  const first = givenCount(start);
  const letter = (id: number) => letterOf(start, steps, id);
  const pair = (ids: readonly [number, number]) => ids.map(letter);
  /** The circle just drawn is "that circle". The triangle's two are named by their centers. */
  const circle = (id: number) => {
    const step = steps[id - first];
    return step?.make === "circle" ? `the circle around ${letter(step.center)}` : "";
  };
  const circleAt = (id: number) => {
    const step = steps[id - first] as Step | undefined;
    return step?.make === "circle" ? step : null;
  };
  /** The circle's name for a step. When two are around the same point by then, it takes the width as well. */
  const around = (id: number, before: number) => {
    const me = circleAt(id)!;
    const twin = steps
      .slice(0, before)
      .some((s, i) => s.make === "circle" && s.center === me.center && first + i !== id);
    return `the circle around ${letter(me.center)}${twin ? ` that's as wide as ${pair(me.width).join("")}` : ""}`;
  };
  return { start, first, letter, pair, circle, circleAt, around };
}

export interface Explained {
  why: string;
  /** What would make it right. */
  fix: string;
}
/** Opening the compass and drawing, which is said the same way at every level after the first. */
export function drawSays(problem: ReviewProblem, i: number): string {
  const { letter, pair } = talk(problem);
  const step = problem.steps[i] as Extract<Step, { make: "circle" }>;
  const again = problem.steps.slice(0, i).some((s) => JSON.stringify(s) === JSON.stringify(step));
  const open = `Open the compass from ${wide(pair(step.width))}. Put the needle on ${letter(step.center)}`;
  return again ? `${open} again, and draw the same circle.` : `${open}, and draw a circle.`;
}
export const eyedWhy = (me: string) =>
  `Nothing makes ${me} exact. It looks right in this picture, but if a given point moves, ${me} is wrong.`;
