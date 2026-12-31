import type { Step } from "../../core/constructions";
import { flawIn, type ReviewProblem } from "./practice";
import { drawSays, eyedWhy, talk, wide, type Explained } from "./talk";

/* Level 3's steps in words, and why the bad one is bad. */

function squaring(problem: ReviewProblem) {
  const { task, steps } = problem;
  const { first, letter, pair } = talk(problem);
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
  /** The given line that points get marked on, by its number. */
  const given = (id: number) => (task !== "copy-angle" ? "line AB" : id === first - 1 ? "side DE" : "side AC");
  /** The letter of the first point marked on a given line. */
  const markOn = (line: number) => {
    const i = steps.findIndex((s) => (s.make === "cross" && s.of[0] === line) || (s.make === "on" && s.of === line));
    return i < 0 ? "" : letter(first + i);
  };
  return { circleAt, around, given, markOn };
}

export function squareSays(problem: ReviewProblem): string[] {
  const { task, steps } = problem;
  const { first, letter, pair } = talk(problem);
  const { circleAt, around, given } = squaring(problem);
  return steps.map((step, i) => {
    const me = letter(first + i);
    switch (step.make) {
      case "circle":
        return drawSays(problem, i);
      case "line":
        return `Draw the line through ${pair(step.through).join(" and ")}.`;
      case "cross": {
        const [a, b] = step.of;
        if (circleAt(a)) return `Mark ${me} at a place where ${around(a, i)} and ${around(b, i)} cross.`;
        const where = `Mark ${me} where ${around(b, i)} crosses ${given(a)}`;
        const center = circleAt(b)!.center;
        if (task === "upright-by")
          return center === 0
            ? `${where}, on the other side of A from B.`
            : `${where}. If there are two places, it's the one farther along from B toward A.`;
        if (task === "copy-angle" && center === 1) return `${where}, away from A.`;
        return task === "copy-angle" && center === 4 ? `${where}, past E.` : `${where}.`;
      }
      case "on": {
        const at = circleAt(step.of) ? around(step.of, i) : given(step.of);
        if (task === "parallel-by") return `Mark ${me} on ${at}, where line C${me} looks parallel to line AB.`;
        if (task === "upright-by")
          return circleAt(step.of)
            ? `Mark ${me} on ${at}, where A${me} looks like it makes a right angle with line AB.`
            : `Mark ${me} on ${at}, on the other side of A from B, where A${me} looks as long as AB.`;
        return circleAt(step.of)
          ? `Mark ${me} on ${at}, where the new angle looks as big as the angle at A.`
          : `Mark ${me} on ${at}, where ${at === "side AC" ? "A" : "D"}${me} looks as long as AB.`;
      }
      case "free":
        return "";
    }
  });
}

export function explainSquare(problem: ReviewProblem): Explained {
  const { step: at, slip, instead } = flawIn(problem);
  const { first, letter, pair } = talk(problem);
  const bad = problem.steps[at];
  const me = letter(first + at);
  const by = { "upright-by": upright, "parallel-by": parallel, "copy-angle": angle }[problem.task as "upright-by"];
  if (slip === "by-eye" && bad.make === "on") return { why: eyedWhy(me), fix: by(problem).eyed(me, bad.of) };
  if (slip === "wrong-crossing" && bad.make === "cross") return by(problem).crossed(me, bad.of);
  if (bad.make !== "circle" || instead?.make !== "circle") return { why: "", fix: "" };
  if (slip === "changed-width")
    return {
      why: by(problem).width(first + at, pair(bad.width).join(""), pair(instead.width).join("")),
      fix: `Open the compass from ${wide(pair(instead.width))} instead, and the rest works.`,
    };
  const [was, now] = [letter(bad.center), letter(instead.center)];
  return {
    why: by(problem).center(first + at, was, now),
    fix: `Keep the same compass width and put the needle on ${now} instead, and the rest works.`,
  };
}

interface Reasons {
  /** What would make a point placed by eye exact, given what it's on. */
  eyed: (me: string, on: number) => string;
  width: (id: number, has: string, needs: string) => string;
  center: (id: number, was: string, now: string) => string;
  crossed: (me: string, of: readonly [number, number]) => Explained;
}

/** The circle a point on a given line was found with, or null if there isn't one. */
const finder = ({ steps }: ReviewProblem, line: number) => {
  const step = steps.find((s) => s.make === "cross" && s.of[0] === line);
  return step?.make === "cross" ? step.of[1] : null;
};

function upright(problem: ReviewProblem): Reasons {
  const { first, letter } = talk(problem);
  const { circleAt, markOn } = squaring(problem);
  const mark = markOn(first - 2);
  const round = finder(problem, first - 2);
  const centerOf = (id: number) => letter(circleAt(id)!.center);
  /** The other of the two matching circles. */
  const other = (id: number) =>
    problem.steps.findIndex((s, i) => s.make === "circle" && first + i !== id && first + i !== round) + first;
  return {
    eyed: (me, on) =>
      circleAt(on)
        ? `One more circle would fix it: around ${centerOf(on) === "B" ? mark : "B"}, as wide as C to D. ${me} goes where it crosses the circle around ${centerOf(on)}.`
        : `A circle would fix it: around A, through B. ${me} goes where it crosses line AB on the other side of A.`,
    width: (id, has) =>
      id === round
        ? `A has to be exactly halfway between B and ${mark}. This circle is as wide as ${has}, not AB, so ${mark} isn't as far from A as B is.`
        : `This circle is as wide as ${has}, and the one around ${centerOf(other(id))} is as wide as CD. The two circles have to match, or the places where they cross aren't the same distance from B and ${mark}.`,
    center: (id, was) =>
      id === round
        ? `This step finds a point on the line that's as far from A as B is. A circle around ${was} measures from ${was}, not from A.`
        : `The two matching circles need centers with A exactly halfway between them. A is halfway between B and ${mark}, but ${was === "A" ? "this circle is around A itself" : `not between ${centerOf(other(id))} and ${was}`}.`,
    crossed: (me, of) => {
      const used = of.find((id) => id !== round)!;
      const [one, two] = centerOf(used) === "B" ? ["B", mark] : [mark, "B"];
      return {
        why: `${me} is on the circle around ${one}, but not on the circle around ${two}. So it isn't the same distance from ${one} and ${two}.`,
        fix: `Mark ${me} where the circles around ${one} and ${two} cross instead.`,
      };
    },
  };
}

function parallel(problem: ReviewProblem): Reasons {
  const { first, letter } = talk(problem);
  const { circleAt } = squaring(problem);
  const me = letter(first + problem.steps.findIndex((s) => s.make === "cross" || s.make === "on"));
  const end = `${me} goes where the two circles cross, on the other side of line BC from A.`;
  const isC = (id: number) => circleAt(id)!.center === 2;
  return {
    eyed: (_, on) =>
      `One more circle would fix it: ${isC(on) ? "around B, as wide as A to C" : "around C, as wide as A to B"}. ${end}`,
    width: (id, has, needs) =>
      `This circle makes ${isC(id) ? "C" : "B"}${me} as long as ${has}. It has to be as long as ${needs}, because the lines are only sure to be parallel when opposite sides match.`,
    center: (_, was, now) =>
      `The width is right, but it measures from wherever the needle is. This circle sets the length of ${was}${me}, and the plan needs it to set the length of ${now}${me}.`,
    crossed: (_, of) =>
      circleAt(of[0])
        ? {
            why: `Both lengths are right, but the circles cross in two places. At this one, line C${me} isn't parallel to line AB.`,
            fix: `Mark ${me} at the other crossing instead, on the other side of line BC from A.`,
          }
        : {
            why: `${me} is on the circle around ${isC(of[1]) ? "C" : "B"}, but not on the circle around ${isC(of[1]) ? "B" : "C"}. So only one of the two new lengths is right.`,
            fix: `Mark ${me} where the two circles cross instead, on the other side of line BC from A.`,
          },
  };
}

function angle(problem: ReviewProblem): Reasons {
  const { first } = talk(problem);
  const { circleAt, markOn } = squaring(problem);
  const [atA, atD] = [finder(problem, first - 2), finder(problem, first - 1)];
  const [side, base] = [markOn(first - 2), markOn(first - 1)];
  return {
    eyed(me, on) {
      if (circleAt(on))
        return `One more circle would fix it: around ${base}, as wide as B to ${side}. ${me} goes where it crosses the circle around D.`;
      return on === first - 2
        ? `A circle would fix it: around A, through B. ${me} goes where it crosses side AC.`
        : `The circle around D would fix it, if it were drawn before this step. ${me} goes where it crosses side DE.`;
    },
    width: (id, has) =>
      id === atA || id === atD
        ? `This circle is as wide as ${has}, and the one around ${id === atA ? "D" : "A"} is as wide as AB. The two have to match, so that the marked points on both angles are the same distance from the corner.`
        : `This circle has to copy the distance across the angle at A, between two points that are the same distance from A. Those are B and ${side}, but this circle copies ${has}.`,
    center(id, was) {
      if (id === atA)
        return `This step finds a point on side AC that's as far from A as B is. A circle around ${was} measures from ${was}, not from A.`;
      if (id === atD)
        return `This step finds a point on side DE that's as far from D as B is from A. A circle around ${was} measures from ${was}, not from D.`;
      return `The distance across has to start at a point that's as far from D as B is from A. That's ${base}, not ${was}.`;
    },
    crossed: (me) => ({
      why: `${me} is on side DE itself, so the line from D through ${me} doesn't open an angle at all.`,
      fix: `Mark ${me} where the circles around D and ${base} cross instead.`,
    }),
  };
}
