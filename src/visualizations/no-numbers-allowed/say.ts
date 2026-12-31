import { givenCount, letterOf, usedBy, type Step } from "../../core/constructions";
import { flawIn, type ReviewProblem } from "./practice";
import { startOf } from "./work";

/*
 * A classmate's steps in words, and why the bad one is bad. The words say what was done, and never that it's wrong:
 * a point placed by eye is one that doesn't say what it was found with.
 */

const wide = (letters: readonly string[]) => letters.join(" to ");

function talk({ task, points, steps }: ReviewProblem) {
  const start = startOf(task, points);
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

export const stepSays = (problem: ReviewProblem): string[] =>
  isHalving(problem) ? halvesSays(problem) : sameSays(problem);

function sameSays(problem: ReviewProblem): string[] {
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
export const explain = (problem: ReviewProblem): Explained =>
  isHalving(problem) ? explainHalves(problem) : explainSame(problem);

function explainSame(problem: ReviewProblem): Explained {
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

/* ---- level 2 ---- */

const isHalving = ({ task }: ReviewProblem) => task === "middle-by" || task === "fair-by" || task === "half-angle";

/** What level 2 needs besides the letters: where circles are centered, and what the line being marked is called. */
function halving(problem: ReviewProblem) {
  const { task, steps } = problem;
  const { first, letter } = talk(problem);
  const center = (id: number) => {
    const step = steps[id - first];
    return step?.make === "circle" ? step.center : -1;
  };
  const around = (id: number) => letter(center(id));
  /** The given line that points get marked on, by its number. */
  const given = (id: number) => {
    if (task === "half-angle") return "side AC";
    return task === "fair-by" && id === first - 1 ? "line EF" : "AB";
  };
  const isCircle = (id: number) => center(id) >= 0;
  return { center, around, given, isCircle };
}

function halvesSays(problem: ReviewProblem): string[] {
  const { task, steps } = problem;
  const { first, letter, pair } = talk(problem);
  const { center, around, given, isCircle } = halving(problem);
  const angle = task === "half-angle";
  return steps.map((step, i) => {
    const me = letter(first + i);
    switch (step.make) {
      case "circle": {
        const again = steps.slice(0, i).some((s) => JSON.stringify(s) === JSON.stringify(step));
        const open = `Open the compass from ${wide(pair(step.width))}. Put the needle on ${letter(step.center)}`;
        return again ? `${open} again, and draw the same circle.` : `${open}, and draw a circle.`;
      }
      case "line":
        return `Draw the line through ${pair(step.through).join(" and ")}.`;
      case "cross": {
        const [a, b] = step.of;
        if (isCircle(a) && isCircle(b)) {
          const two = `the circles around ${around(a)} and ${around(b)} cross`;
          if (angle) return `Mark ${me} at a place where ${two}.`;
          const before = steps.slice(0, i).findIndex((s) => s.make === "cross" || s.make === "on");
          if (before < 0) return `Mark ${me} at a place where ${two}.`;
          return steps[before].make === "on"
            ? `Mark ${me} where ${two}, on the other side of AB from ${letter(first + before)}.`
            : `Mark ${me} at the other place where those circles cross.`;
        }
        if (!isCircle(b)) return `Mark ${me} where the new line crosses ${given(a)}.`;
        const away = angle && center(b) !== 0 ? ", away from A" : "";
        return `Mark ${me} where the circle around ${around(b)} crosses ${given(a)}${away}.`;
      }
      case "on":
        if (angle)
          return isCircle(step.of)
            ? `Mark ${me} on the circle around ${around(step.of)}, where it looks like the middle of the angle.`
            : `Mark ${me} on side AC, where A${me} looks as long as AB.`;
        if (isCircle(step.of))
          return `Mark ${me} on the circle around ${around(step.of)}, where it looks as far from A as from B.`;
        return task === "fair-by"
          ? `Mark ${me} on line EF, where it looks as far from A as from B.`
          : `Mark ${me} on AB, where it looks like the middle.`;
      case "free":
        return "";
    }
  });
}

function explainHalves(problem: ReviewProblem): Explained {
  const { task, steps } = problem;
  const { first, letter, pair } = talk(problem);
  const { around, given, isCircle } = halving(problem);
  const { step: at, slip, instead } = flawIn(problem);
  const bad = steps[at];
  const me = letter(first + at);
  const angle = task === "half-angle";
  const kept = angle ? "A to B" : "C to D";
  const circles = steps.flatMap((s, i) => (s.make === "circle" ? [first + i] : []));

  if (slip === "by-eye" && bad.make === "on") {
    const why = `Nothing makes ${me} exact. It looks right in this picture, but if a given point moves, ${me} is wrong.`;
    if (!isCircle(bad.of)) {
      if (angle)
        return { why, fix: `A circle would fix it: around A, through B. ${me} goes where it crosses side AC.` };
      return {
        why,
        fix: `Those two circles cross in one more place. Draw the line through both places. ${me} goes where it crosses ${given(bad.of)}.`,
      };
    }
    if (!angle) {
      const other = around(circles.find((id) => id !== bad.of)!);
      return {
        why,
        fix: `The circle around ${other} would fix it, if it were drawn before this step. ${me} goes where the two circles cross.`,
      };
    }
    const mark = letter(first + 1);
    const other = around(bad.of) === "B" ? mark : "B";
    return {
      why,
      fix: `One more circle would fix it: around ${other}, as wide as ${kept}. ${me} goes where it crosses the circle around ${around(bad.of)}.`,
    };
  }

  if (bad.make === "circle" && instead?.make === "circle") {
    const [was, now] = [letter(bad.center), letter(instead.center)];
    if (slip === "changed-width") {
      const [has, ends] = [pair(bad.width), angle ? `B and ${letter(first + 1)}` : "A and B"];
      return {
        why: `This circle is as wide as ${has.join("")}, and the other one is as wide as ${angle ? "AB" : "CD"}. The two circles have to match, or the places where they cross aren't the same distance from ${ends}.`,
        fix: `Open the compass from ${kept} instead, and the rest works.`,
      };
    }
    const fix = `Keep the same compass width and put the needle on ${now} instead, and the rest works.`;
    if (!angle) {
      const other = around(circles.find((id) => id !== first + at)!);
      return {
        why: `The width is right, but it measures from wherever the needle is. These circles cross at places that are the same distance from ${was} and ${other}. They need to be the same distance from A and B.`,
        fix,
      };
    }
    return at === 0
      ? {
          why: `This step finds a point on side AC that's as far from A as B is. A circle around ${was} measures from ${was}, not from A.`,
          fix,
        }
      : {
          why: `The two circles need centers that are the same distance from A. B and ${now} are, but ${was} isn't.`,
          fix,
        };
  }

  // The wrong crossing.
  if (bad.make !== "cross") return { why: "", fix: "" };
  const [a, b] = bad.of;
  if (angle) {
    const side = around(b);
    const two = `B and ${letter(first + 1)}`;
    return {
      why: `${me} is on the circle around ${side}, but not on the circle around ${side === "B" ? letter(first + 1) : "B"}. So it isn't the same distance from ${two}.`,
      fix: `Mark ${me} where the circles around ${two} cross instead.`,
    };
  }
  const line = steps.find((s): s is Extract<Step, { make: "line" }> => s.make === "line")!;
  const fix = `Mark ${me} where the line through ${pair(line.through).join(" and ")} crosses ${task === "fair-by" ? "line EF" : "AB"} instead.`;
  if (!isCircle(b)) return { why: `${me} is as far from A as from B, but it isn't on line EF.`, fix };
  const [near, far] = around(b) === "A" ? ["A", "B"] : ["B", "A"];
  return {
    why: `${me} is an exact place on ${given(a)}, but the circle only says how far it is from ${near}. Its distance from ${far} is different.`,
    fix,
  };
}
