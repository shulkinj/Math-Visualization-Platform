import { givenCount } from "./geometry";
import { isPoint } from "./replay";
import type { Arc, Start, Step, Which, XY } from "./types";

/** More steps than any task needs, and few enough to replay quickly. */
export const MOST_STEPS = 60;
const FARTHEST = 1000;
const MOST_IDS = 200;
const MOST_ARCS = 40;

const isId = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) < MOST_IDS;
function readPair(x: unknown): [number, number] | null {
  return Array.isArray(x) && x.length === 2 && isId(x[0]) && isId(x[1]) && x[0] !== x[1] ? [x[0], x[1]] : null;
}
export function readPlace(x: unknown): XY | null {
  const fine = (n: unknown): n is number => typeof n === "number" && Math.abs(n) <= FARTHEST;
  return Array.isArray(x) && x.length === 2 && fine(x[0]) && fine(x[1]) ? [x[0], x[1]] : null;
}
function readWhich(x: unknown): Which | null {
  if (x === 0 || x === 1) return x;
  const not = (x as { not?: unknown } | null)?.not;
  return isId(not) ? { not } : null;
}

/** Undefined is the whole circle, and null isn't arcs at all. */
function readArcs(x: unknown): Arc[] | undefined | null {
  if (x === undefined) return undefined;
  if (!Array.isArray(x) || x.length === 0 || x.length > MOST_ARCS) return null;
  const arcs = x.map((arc: unknown): Arc | null => {
    if (!Array.isArray(arc) || arc.length !== 2) return null;
    const [from, to] = arc as unknown[];
    if (typeof from !== "number" || typeof to !== "number") return null;
    return from >= 0 && from < 1 && to >= from && to <= from + 1 ? [from, to] : null;
  });
  return arcs.every((arc) => arc !== null) ? arcs : null;
}

function readStep(raw: unknown): Step | null {
  if (typeof raw !== "object" || raw === null) return null;
  const x = raw as Record<string, unknown>;
  switch (x.make) {
    case "free": {
      const at = readPlace(x.at);
      return at && { make: "free", at };
    }
    case "on": {
      const at = readPlace(x.at);
      return at && isId(x.of) ? { make: "on", of: x.of, at } : null;
    }
    case "cross": {
      const [of, which] = [readPair(x.of), readWhich(x.which)];
      return of && which !== null ? { make: "cross", of, which } : null;
    }
    case "line": {
      const through = readPair(x.through);
      return through && { make: "line", through };
    }
    case "halve": {
      const between = readPair(x.between);
      return between && { make: "halve", between };
    }
    case "split": {
      const sides = readPair(x.sides);
      const fine = sides && isId(x.corner) && !sides.includes(x.corner);
      return fine ? { make: "split", corner: x.corner as number, sides } : null;
    }
    case "circle": {
      const [width, arcs] = [readPair(x.width), readArcs(x.arcs)];
      if (!width || !isId(x.center) || arcs === null) return null;
      return { make: "circle", center: x.center, width, ...(arcs && { arcs }) };
    }
    default:
      return null;
  }
}

/** Steps sent by anyone at all, or null if they aren't steps. Use `fits` once you know the start. */
export function readSteps(raw: unknown): Step[] | null {
  if (!Array.isArray(raw) || raw.length > MOST_STEPS) return null;
  const steps = raw.map(readStep);
  return steps.every((s) => s !== null) ? steps : null;
}

/** The things pointed to, or null. */
export function readAnswer(raw: unknown): number[] | null {
  return Array.isArray(raw) && raw.length > 0 && raw.length <= 12 && raw.every(isId) ? raw : null;
}

/** Whether every step uses only things made before it, of the right kind. */
export function fits(start: Start, steps: readonly Step[], answer: readonly number[] = []): boolean {
  const first = givenCount(start);
  const point = (id: number, before: number) => id < before && isPoint(start, steps, id);
  const shape = (id: number, before: number) => id < before && !isPoint(start, steps, id);
  return (
    answer.every((id) => id < first + steps.length) &&
    steps.every((step, i) => {
      const at = first + i;
      switch (step.make) {
        case "free":
          return true;
        case "on":
          return shape(step.of, at);
        case "line":
          return step.through.every((id) => point(id, at));
        case "halve":
          return step.between.every((id) => point(id, at));
        case "split":
          return [step.corner, ...step.sides].every((id) => point(id, at));
        case "circle":
          return point(step.center, at) && step.width.every((id) => point(id, at));
        case "cross":
          return step.of.every((id) => shape(id, at)) && (typeof step.which === "number" || point(step.which.not, at));
      }
    })
  );
}
