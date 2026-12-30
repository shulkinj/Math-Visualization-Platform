import { useMemo, useState } from "react";
import { draw, givenCount, isPoint, type Start, type Step, type XY } from "../../core/constructions";

export type Tool = "point" | "line" | "compass" | "move";

interface Moment {
  start: Start;
  steps: readonly Step[];
}

/** A construction being made: its steps, with undo and redo, the tool in hand, and how wide the compass is. */
export function useConstruction(first: Start) {
  const [history, setHistory] = useState<{ list: Moment[]; at: number }>({
    list: [{ start: first, steps: [] }],
    at: 0,
  });
  const [tool, setToolOnly] = useState<Tool>("compass");
  const [width, setWidth] = useState<readonly [number, number] | null>(null);
  /** The first of two points, while the second is being chosen. */
  const [chosen, setChosen] = useState<number | null>(null);
  const { start, steps } = history.list[history.at];
  const count = givenCount(start) + steps.length;

  const go = (at: number) => {
    const then = history.list[at];
    const left = givenCount(then.start) + then.steps.length;
    setHistory({ ...history, at });
    setChosen(null);
    if (width?.some((id) => id >= left)) setWidth(null);
  };
  /** Replaces the present while something is being dragged, and otherwise adds a moment to go back to. */
  const put = (moment: Moment, during = false) =>
    setHistory(({ list, at }) =>
      during ? { list: list.with(at, moment), at } : { list: [...list.slice(0, at + 1), moment], at: at + 1 },
    );

  return {
    start,
    steps,
    count,
    figure: useMemo(() => draw(start, steps), [start, steps]),
    tool,
    setTool: (next: Tool) => {
      setToolOnly(next);
      setChosen(null);
    },
    width,
    setWidth,
    chosen,
    setChosen,
    add: (...more: Step[]) => put({ start, steps: [...steps, ...more] }),
    /** Call before a drag, so undo goes back to where it began. */
    hold: () => put({ start, steps }),
    /** Moves a given point, or one placed by eye. */
    move: (id: number, at: XY, during = false) => {
      const step = steps[id - givenCount(start)] as Step | undefined;
      if (id < start.points.length) put({ start: { ...start, points: start.points.with(id, at) }, steps }, during);
      else if (step && "at" in step) put({ start, steps: steps.with(id - givenCount(start), { ...step, at }) }, during);
    },
    canMove: (id: number) =>
      id < start.points.length || (isPoint(start, steps, id) && "at" in (steps[id - givenCount(start)] ?? {})),
    undo: history.at > 0 ? () => go(history.at - 1) : null,
    redo: history.at < history.list.length - 1 ? () => go(history.at + 1) : null,
    /** Back to the figure given. It can be undone. */
    clear:
      steps.length > 0 || start !== first
        ? () => {
            put({ start: first, steps: [] });
            setChosen(null);
            setWidth(null);
          }
        : null,
  };
}

export type Construction = ReturnType<typeof useConstruction>;
