import { useEffect, useMemo, useRef, useState } from "react";
import {
  globalOptions,
  itemOptions,
  ratTex,
  status as statusOf,
  type Equation,
  type Frame,
  type Item,
  type MoveCode,
  type MoveOption,
  type MoveResult,
  type Side,
  type Status,
} from "../../core/algebra";

export interface SolverStep {
  eq: Equation;
  label: string;
  why?: string;
  /** The move that led here, as plain data. */
  code?: MoveCode | null;
}

export interface EquationSolver {
  /** Every equation reached so far, starting with the start equation. */
  history: SolverStep[];
  current: SolverStep;
  status: Status;
  /** Moves made so far (history length minus one). */
  moves: number;
  /** True while a move's frames are playing. */
  animating: boolean;
  /** True once the equation is solved, or has no solution, or every x works. */
  done: boolean;
  /** What to draw right now: the playing frame, or the current equation. */
  frame: Frame;
  /** Status to give EquationView (always "solving" mid-animation, so the flash waits). */
  viewStatus: Status;
  /** The move being played, if any. */
  active: MoveResult | null;
  /** The step to caption: the move playing, else the last move made, else null at the start. */
  caption: SolverStep | MoveResult | null;
  selected: { side: Side; id: string } | null;
  selectedItem: Item | null;
  /** A short explanation for the current selection (e.g. a term inside parentheses), as TexText. */
  hint: string | null;
  /** Moves for the selected item, or whole-equation moves when nothing is selected. */
  options: MoveOption[];
  play: (move: MoveResult, code?: MoveCode | null) => void;
  pick: (side: Side, id: string, inner: boolean) => void;
  clearSelection: () => void;
  /** Go back to history[index], dropping later steps. */
  goTo: (index: number) => void;
  undo: () => void;
  restart: () => void;
}

/**
 * State machine for an interactive equation: selection, the moves on offer,
 * playing a move frame by frame, and a branching history.
 *
 * Changing `start` does not reset it: key the component that calls this by
 * the start equation so a new equation starts fresh.
 */
export interface SolverOptions {
  /** How long each frame of a move shows, in ms. */
  frameMs?: number;
  /** How long a frame where terms cancel, combine, distribute or factor shows, in ms: longer, so young students can follow it. */
  cancelMs?: number;
}

export function useEquationSolver(
  start: Equation,
  { frameMs = 800, cancelMs = frameMs * 2 }: SolverOptions = {},
): EquationSolver {
  const [history, setHistory] = useState<SolverStep[]>([{ eq: start, label: "Start" }]);
  const [frame, setFrame] = useState<Frame | null>(null); // non-null while a move is playing
  const [active, setActive] = useState<MoveResult | null>(null);
  const [selected, setSelected] = useState<{ side: Side; id: string } | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const timers = useRef<number[]>([]);

  const current = history[history.length - 1];
  const status = useMemo(() => statusOf(current.eq), [current.eq]);
  const moves = history.length - 1;
  const animating = frame !== null;
  const done = status.kind !== "solving";

  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  useEffect(() => clearTimers, []);

  const clearSelection = () => {
    setSelected(null);
    setHint(null);
  };

  // Escape clears the selection.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") clearSelection();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const play = (m: MoveResult, code: MoveCode | null = null) => {
    clearTimers();
    clearSelection();
    setActive(m);
    let at = 0;
    for (const f of m.frames) {
      timers.current.push(window.setTimeout(() => setFrame(f), at));
      at += f.cancel?.length || f.merge?.length || f.slow ? cancelMs : f.hideGroup ? frameMs * 1.25 : frameMs;
    }
    timers.current.push(
      window.setTimeout(() => {
        setFrame(null);
        setActive(null);
        setHistory((h) => [...h, { eq: m.result, label: m.label, why: m.why, code }]);
      }, at),
    );
  };

  const goTo = (index: number) => {
    clearTimers();
    setFrame(null);
    setActive(null);
    clearSelection();
    setHistory((h) => h.slice(0, index + 1));
  };

  const pick = (side: Side, id: string, inner: boolean) => {
    if (animating || done) return;
    if (selected?.id === id && !inner) return clearSelection();
    setSelected({ side, id });
    const item = current.eq[side].find((i) => i.id === id);
    setHint(
      inner && item?.type === "group"
        ? `That term is inside parentheses, so it's tied to the rest of the group: the whole group is multiplied by $${ratTex(item.factor)}$. Work on the group as one piece.`
        : null,
    );
  };

  const selectedItem = (selected && current.eq[selected.side].find((i) => i.id === selected.id)) || null;
  const options = selected ? itemOptions(current.eq, selected.side, selected.id) : globalOptions(current.eq);

  return {
    history,
    current,
    status,
    moves,
    animating,
    done,
    frame: frame ?? { eq: current.eq },
    viewStatus: animating ? { kind: "solving" } : status,
    active,
    caption: active ?? (moves > 0 ? current : null),
    selected,
    selectedItem,
    hint,
    options,
    play,
    pick,
    clearSelection,
    goTo,
    undo: () => goTo(Math.max(0, history.length - 2)),
    restart: () => goTo(0),
  };
}
