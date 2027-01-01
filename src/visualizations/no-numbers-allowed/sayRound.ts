import { crossings, draw, samePlace, sizeOf, type Step, type XY } from "../../core/constructions";
import { flawIn, startFor, type ReviewProblem } from "./practice";
import { drawSays, eyedWhy, talk, wide, type Explained } from "./talk";
import { placeOf } from "./tasks";
import { madeFor } from "./work";

/* Level 4's steps in words, and why the bad one is bad. */

const GIVEN = "the given circle";

export function roundSays(problem: ReviewProblem): string[] {
  const { task, steps } = problem;
  const { start, first, letter, pair, circleAt, around } = talk(problem);
  const figure = draw(start, steps);
  const size = sizeOf(start.points);
  /** What a line or circle is called, to someone looking at step i. */
  const shape = (id: number, i: number) => {
    if (id === 2) return GIVEN;
    if (circleAt(id)) return around(id, i);
    const step = steps[id - first] as Step | undefined;
    return step?.make === "line" ? `line ${pair(step.through).join("")}` : "line AB";
  };
  return steps.map((step, i) => {
    const me = letter(first + i);
    switch (step.make) {
      case "circle":
        return drawSays(problem, i);
      case "line":
        return `Draw the line through ${pair(step.through).join(" and ")}.`;
      case "cross": {
        const [a, b] = step.of;
        if (task === "square-by" && i === 0)
          return `Mark ${me} where line AB crosses ${GIVEN} again, straight across from B.`;
        // Whatever moves goes first: the circle or line just drawn, and then what it crosses.
        const where =
          a === 2 ? `where ${shape(b, i)} crosses ${GIVEN}` : `where ${shape(a, i)} and ${shape(b, i)} cross`;
        if (typeof step.which === "object") {
          const known = placeOf(figure, step.which.not)!;
          const there = crossings(figure[a], figure[b]).some((x) => x && samePlace(x, known, size));
          return `Mark ${me} ${where}, ${there ? "at the place that isn't" : "at the place farther from"} ${letter(step.which.not)}.`;
        }
        const before = steps.slice(0, i).some((s) => s.make === "cross" && String(s.of) === String(step.of));
        return `Mark ${me} at ${before ? "the other" : "a"} place ${where}.`;
      }
      case "on": {
        if (circleAt(step.of)) return `Mark ${me} on ${around(step.of, i)}, where it looks as far from B as from C.`;
        if (task === "square-by" && i < 2) return `Mark ${me} on ${GIVEN}, where it looks halfway between B and C.`;
        const done = madeFor(task, start, steps).at(-2)!;
        const like = first + i > done ? [`B${me}`, `B${letter(done)}`] : [`${i === 0 ? "B" : "C"}${me}`, "AB"];
        return `Mark ${me} on ${GIVEN}, where ${like[0]} looks as long as ${like[1]}.`;
      }
      default:
        return "";
    }
  });
}

export function explainRound(problem: ReviewProblem): Explained {
  return problem.task === "third" ? explainTriangle(problem) : explainSquareIn(problem);
}

/** The corners are two steps apart, and the last is found with the width from B to the second. */
function explainTriangle(problem: ReviewProblem): Explained {
  const { steps } = problem;
  const { start, first, letter, pair, circleAt } = talk(problem);
  const { step: at, slip, instead } = flawIn(problem);
  const bad = steps[at];
  const me = letter(first + at);
  const [two, three] = madeFor(problem.task, start, steps);
  const side = `B${letter(two)}`;
  const isLast = first + at === three;
  if (slip === "by-eye") {
    const fix = isLast
      ? `One more circle would fix it: around B, as wide as B to ${letter(two)}. ${me} goes where it crosses ${GIVEN}, at the place that isn't ${letter(two)}.`
      : `A circle would fix it: around ${at === 0 ? "B" : "C"}, as wide as A to B. ${me} goes where it crosses ${GIVEN}${at === 0 ? "" : ", at the place that isn't B"}.`;
    return { why: eyedWhy(me), fix };
  }
  if (bad.make === "circle" && instead?.make === "circle") {
    if (slip === "changed-width")
      return {
        why: `This circle is as wide as ${pair(bad.width).join("")}, which is one step around ${GIVEN}. Each side of this triangle has to span two steps, like ${side} does.`,
        fix: `Open the compass from ${wide(pair(instead.width))} instead, and the rest works.`,
      };
    return {
      why: `The width is right, but it measures from wherever the needle is. The third corner has to be as far from B, and from ${letter(two)}, as they are from each other. This circle measures from ${letter(bad.center)}, which isn't a corner.`,
      fix: `Keep the same compass width and put the needle on B instead. The circle crosses ${GIVEN} at ${letter(two)} and at the third corner.`,
    };
  }
  if (!isLast)
    return {
      why: `${me} is an exact place, but it isn't on ${GIVEN}. Every corner has to be on that circle.`,
      fix: `Mark ${me} where the circle around C crosses ${GIVEN} instead, at the place that isn't B.`,
    };
  const last = steps.findLastIndex((s) => s.make === "circle");
  const center = circleAt(first + last)!.center;
  return {
    why: `${me} isn't on the circle that's as wide as ${side}. So the new side isn't as long as ${side}, and the three sides don't all match.`,
    fix: `Mark ${me} where the circle around ${letter(center)} that's as wide as ${side} crosses ${GIVEN} instead, at the place that isn't ${letter(center === 1 ? two : 1)}.`,
  };
}

function explainSquareIn(problem: ReviewProblem): Explained {
  const { steps } = problem;
  const { start, first, letter, pair, circleAt } = talk(problem);
  const { step: at, slip, instead } = flawIn(problem);
  const bad = steps[at];
  const me = letter(first + at);
  const third = letter(madeFor(problem.task, start, steps)[1]);
  if (slip === "by-eye" && bad.make === "on") {
    if (at === steps.length - 1)
      return {
        why: eyedWhy(me),
        fix: `One more circle would fix it: around B, as wide as B to ${third}. ${me} goes where it crosses ${GIVEN}, at the place that isn't ${third}.`,
      };
    if (bad.of === 2)
      return {
        why: eyedWhy(me),
        fix: `Two matching circles would fix it: around B and around C, both as wide as B to C. The line from A through a place where they cross meets ${GIVEN} exactly halfway between B and C.`,
      };
    const on = circleAt(bad.of)!.center === 1 ? ["B", "C"] : ["C", "B"];
    return {
      why: eyedWhy(me),
      fix: `One more circle would fix it: around ${on[1]}, as wide as B to C. ${me} goes where it crosses the circle around ${on[0]}.`,
    };
  }
  if (bad.make === "circle" && instead?.make === "circle") {
    if (slip === "changed-width")
      return {
        why: `This circle is as wide as ${pair(bad.width).join("")}, which is only as long as the radius. All four sides have to match, so this one has to be as long as the side B${third}.`,
        fix: `Open the compass from B to ${third} instead, and the rest works.`,
      };
    const other = steps.flatMap((s, i) => (s.make === "circle" && i !== at ? [s.center] : []))[0];
    return {
      why: `The circles have to cross at a place that's as far from B as from C. These two cross at a place that's as far from ${letter(bad.center)} as from ${letter(other)}.`,
      fix: `Keep the same compass width and put the needle on ${letter(instead.center)} instead, and the rest works.`,
    };
  }
  if (bad.make !== "cross") return { why: "", fix: "" };
  const around = letter(circleAt(bad.of[0])!.center);
  return {
    why: `${me} is on the circle around ${around}, which isn't the circle the square goes inside. Every corner has to be on ${GIVEN}.`,
    fix: `Mark ${me} where the circle around B that's as wide as B${third} crosses ${GIVEN} instead, at the place that isn't ${third}.`,
  };
}

/** Corners in order around the first point, to join up. */
export function inOrder(points: readonly (XY | null)[], ids: readonly number[]): number[] {
  const [a] = points;
  const turn = (id: number) => (a && points[id] ? Math.atan2(points[id][1] - a[1], points[id][0] - a[0]) : 0);
  return [...ids].sort((p, q) => turn(p) - turn(q));
}
export const cornersIn = (problem: ReviewProblem): number[] => {
  const start = startFor(problem);
  const figure = draw(start, problem.steps);
  const places = figure.map((_, id) => placeOf(figure, id));
  return inOrder(places, [1, ...madeFor(problem.task, start, problem.steps)]);
};
