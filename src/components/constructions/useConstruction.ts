import { useMemo, useState } from "react";
import {
  draw,
  givenCount,
  isPoint,
  keepsSide,
  withArc,
  type Arc,
  type Start,
  type Step,
  type XY,
} from "../../core/constructions";

/** The last two do in one step what a compass and a line can do in several. They show only where they're asked for. */
export type Tool = "point" | "line" | "compass" | "move" | "halve" | "split";

type Pair = readonly [number, number];
/** The compass: where its needle is, how wide it's open, and where its pencil is, in turns from where it was set. */
export interface CompassState {
  center: number | null;
  width: Pair | null;
  /** The last width used. Lifting a compass doesn't close it. */
  kept: Pair | null;
  pencil: number;
}
const CLOSED: CompassState = { center: null, width: null, kept: null, pencil: 0 };

interface Moment {
  start: Start;
  steps: readonly Step[];
}

interface Already {
  /** Steps done before the student begins. */
  steps?: readonly Step[];
  /** The tool in hand at first. */
  tool?: Tool;
}

/** A construction being made: its steps, with undo and redo, the tool in hand, and how the compass is set. */
export function useConstruction(first: Start, already: Already = {}) {
  /** What's there to begin with, which starting over goes back to. */
  const [begun] = useState(() => already.steps ?? []);
  const [history, setHistory] = useState<{ list: Moment[]; at: number }>({
    list: [{ start: first, steps: begun }],
    at: 0,
  });
  const [tool, setToolOnly] = useState<Tool>(already.tool ?? "compass");
  const [compass, setCompass] = useState(CLOSED);
  /** The first of two points, while the second is being chosen. */
  const [chosen, setChosen] = useState<number | null>(null);
  /** For an angle, a point on its first side, while the other side is being chosen. */
  const [side, setSide] = useState<number | null>(null);
  const { start, steps } = history.list[history.at];
  const letGo = () => {
    setChosen(null);
    setSide(null);
  };
  const count = givenCount(start) + steps.length;

  const go = (at: number) => {
    const then = history.list[at];
    const left = givenCount(then.start) + then.steps.length;
    setHistory({ ...history, at });
    letGo();
    // It can't stay on a point that's gone.
    const still = (ids: Pair | null) => (ids?.some((id) => id >= left) ? null : ids);
    setCompass(({ center, width, kept, pencil }) =>
      center !== null && center >= left
        ? { ...CLOSED, kept: still(kept) }
        : { center, width: still(width), kept: still(kept), pencil },
    );
  };
  /** Replaces the present while something is being dragged, and otherwise adds a moment to go back to. */
  const put = (moment: Moment, during = false) =>
    setHistory(({ list, at }) =>
      during ? { list: list.with(at, moment), at } : { list: [...list.slice(0, at + 1), moment], at: at + 1 },
    );

  /** The step that already draws the circle the compass is set to, or -1. */
  const circleAt = () => {
    const { center, width } = compass;
    return steps.findIndex(
      (s) => s.make === "circle" && s.center === center && !!width && width.every((id) => s.width.includes(id)),
    );
  };

  return {
    start,
    steps,
    count,
    figure: useMemo(() => draw(start, steps), [start, steps]),
    tool,
    setTool: (next: Tool) => {
      setToolOnly(next);
      letGo();
    },
    compass,
    /** The number of the circle the compass is drawing. */
    circle: circleAt() < 0 ? count : givenCount(start) + circleAt(),
    /** Puts the needle down. The width is to be set next. */
    putNeedle: (center: number | null) => setCompass(({ kept }) => ({ ...CLOSED, center, kept })),
    /** Opens it, or carries it to another center just as wide. */
    openTo: (center: number, width: Pair) => setCompass({ center, width, kept: width, pencil: 0 }),
    /** Draws with the compass as it's set, all the way around or part of it. More of the same circle joins it. */
    swing(arc: Arc | null, pencil = 0) {
      const { center, width } = compass;
      if (center === null || !width) return;
      setCompass({ ...compass, pencil });
      const i = circleAt();
      const old = steps[i];
      if (old?.make !== "circle") {
        const arcs = arc ? withArc([], arc) : undefined;
        return put({ start, steps: [...steps, { make: "circle", center, width, ...(arcs && { arcs }) }] });
      }
      if (!old.arcs) return;
      // Its directions are measured the other way if its width was set the other way.
      const turn = old.width[0] === width[0] ? 0 : 0.5;
      const arcs = arc ? withArc(old.arcs, [arc[0] + turn, arc[1] + turn]) : undefined;
      const { arcs: _, ...whole } = old;
      put({ start, steps: steps.with(i, arcs ? { ...whole, arcs } : whole) });
    },
    chosen,
    /** Chooses the first point, or none. Anything chosen after it is let go. */
    setChosen: (id: number | null) => {
      setChosen(id);
      setSide(null);
    },
    side,
    setSide,
    add: (...more: Step[]) => put({ start, steps: [...steps, ...more] }),
    /** Call before a drag, so undo goes back to where it began. */
    hold: () => put({ start, steps }),
    /** Moves a given point, or one placed by eye. */
    move: (id: number, at: XY, during = false) => {
      const step = steps[id - givenCount(start)] as Step | undefined;
      if (id < start.points.length) {
        const points = start.points.with(id, at);
        if (keepsSide(start, points)) put({ start: { ...start, points }, steps }, during);
      } else if (step && "at" in step)
        put({ start, steps: steps.with(id - givenCount(start), { ...step, at }) }, during);
    },
    canMove: (id: number) =>
      id < start.points.length || (isPoint(start, steps, id) && "at" in (steps[id - givenCount(start)] ?? {})),
    undo: history.at > 0 ? () => go(history.at - 1) : null,
    redo: history.at < history.list.length - 1 ? () => go(history.at + 1) : null,
    /** Back to the figure given. It can be undone. */
    clear:
      steps !== begun || start !== first
        ? () => {
            put({ start: first, steps: begun });
            letGo();
            setCompass(CLOSED);
          }
        : null,
  };
}

export type Construction = ReturnType<typeof useConstruction>;
