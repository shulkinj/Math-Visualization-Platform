import { givenCount, letterOf, usedBy, type Step } from "../../core/constructions";
import { startFor, flawIn, type ReviewProblem } from "./practice";

/*
 * A classmate's steps in words, and why the bad one is bad. The words say what was done, and never that it's wrong:
 * a point placed by eye is one that doesn't say what it was found with.
 */

const wide = (letters: readonly string[]) => letters.join(" to ");

function talk({ task, points, steps }: ReviewProblem) {
  const start = startFor({ kind: "build", task, points });
  const first = givenCount(start);
  const letter = (id: number) => letterOf(start, steps, id);
  const pair = (ids: readonly [number, number]) => ids.map(letter);
  /** The circle just drawn is "that circle". The triangle's two are named by their centers. */
  const circle = (id: number) => {
    const step = steps[id - first];
    return step?.make === "circle" ? `the circle around ${letter(step.center)}` : "";
  };
  return { start, first, letter, pair, circle };
}

export function stepSays(problem: ReviewProblem): string[] {
  const { task, steps } = problem;
  const { first, letter, pair, circle } = talk(problem);
  const triangle = task === "triangle";
  return steps.map((step, i) => {
    const me = letter(first + i);
    switch (step.make) {
      case "circle":
        return `Open the compass from ${wide(pair(step.width))}. Put the needle on ${letter(step.center)}, and draw a circle.`;
      case "line":
        return `Draw the line through ${pair(step.through).join(" and ")}.`;
      case "cross": {
        const [a, b] = step.of;
        if (triangle)
          return a < first
            ? `Mark ${me} where ${circle(b)} crosses AB.`
            : `Mark ${me} at a place where the two circles cross.`;
        const way = step.which === 1 ? "in the direction from E to F" : "in the direction from F to E";
        return `Mark ${me} where that circle crosses the line, ${way}.`;
      }
      case "on":
        return triangle
          ? `Mark ${me} on ${circle(step.of)}, where ${otherSide(problem, me)} looks as long as ${otherSide(problem, "") === "B" ? "EF" : "CD"}.`
          : `Mark ${me} on the line, where ${i === 0 ? `E${me} looks as long as ${missing(problem, i).width.join("")}` : "the second length looks like it ends"}.`;
      case "free":
        return "";
    }
  });
}
/** The side that the one circle there is doesn't take care of. */
const otherSide = ({ steps }: ReviewProblem, me: string) =>
  steps.some((s) => s.make === "circle" && s.center === 0) ? `B${me}` : `A${me}`;

export interface Explained {
  why: string;
  /** What would make it right. */
  fix: string;
}
/** Why the bad step is bad, and what would fix it. */
export function explain(problem: ReviewProblem): Explained {
  const { task, steps } = problem;
  const { first, letter, pair, circle } = talk(problem);
  const { step: at, slip, instead } = flawIn(problem);
  const bad = steps[at];
  const me = letter(first + at);
  const triangle = task === "triangle";
  if (slip === "by-eye" && bad.make === "on") {
    const why = `Nothing makes ${me} exact. It looks right in this picture, but if a given point moves, ${me} is wrong.`;
    if (triangle) {
      const byB = otherSide(problem, "") === "B";
      const [center, width] = byB ? ["B", "E to F"] : ["A", "C to D"];
      return {
        why,
        fix: `A second circle would fix it: around ${center}, as wide as ${width}. ${me} goes where the two circles cross.`,
      };
    }
    const { width, from } = missing(problem, at);
    return {
      why,
      fix: `A circle would fix it: around ${from}, as wide as ${wide(width)}. ${me} goes where it crosses the line, in the direction from E to F.`,
    };
  }
  if (bad.make === "circle" && instead?.make === "circle") {
    const [has, needs] = [pair(bad.width), pair(instead.width)];
    if (slip === "changed-width")
      return {
        why: `A circle copies whatever length the compass is open to. This one copies ${has.join("")}, but the length needed here is ${needs.join("")}.`,
        fix: `Open the compass from ${wide(needs)} instead, and the rest works.`,
      };
    const [was, now] = [letter(bad.center), letter(instead.center)];
    return {
      why: `The compass is open to the right length, but it measures from wherever the needle is. This circle measures from ${was}, and the length has to start at ${now}.`,
      fix: `Keep the same compass width and put the needle on ${now} instead, and the rest works.`,
    };
  }
  if (triangle) {
    const used = usedBy(bad)[1];
    return {
      why: `${me} is on ${circle(used)}, but not on the other circle. So only one of the two new sides has the right length.`,
      fix: `Mark ${me} where the two circles cross instead.`,
    };
  }
  return {
    why: `The circle crosses the line in two places, and this one goes in the direction from F to E. The lengths have to go from E toward F.`,
    fix: `Mark ${me} at the other crossing instead, and the rest works.`,
  };
}

/** The length a by-eye point on the line should have been given, and where it starts. */
function missing(problem: ReviewProblem, at: number): { width: string[]; from: string } {
  const { first, letter, pair } = talk(problem);
  const other = problem.steps.find((s): s is Extract<Step, { make: "circle" }> => s.make === "circle")!;
  const ids: readonly [number, number] = other.width.includes(0) ? [2, 3] : [0, 1];
  return { width: pair(ids), from: at === 0 ? "E" : letter(first + at - 1) };
}
