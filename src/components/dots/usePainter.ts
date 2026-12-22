import { useMemo, useReducer } from "react";
import { keyOf, type Bubble, type Figure } from "../../core/patterns";
import { KIND_COLORS } from "./kinds";

/** One grouping: the groups in each figure, and the kinds in the order they were first used. */
export interface Painting {
  readonly bubbles: readonly (readonly Bubble[])[];
  readonly order: readonly string[];
}

export interface PainterState {
  now: Painting;
  past: readonly Painting[];
  future: readonly Painting[];
  /** Selected dot keys, per figure. Not part of undo. */
  selection: readonly ReadonlySet<string>[];
  activeKind: string;
  nextId: number;
}

export type PainterAction =
  | { type: "toggle"; figure: number; key: string }
  | { type: "add"; figure: number; keys: readonly string[] }
  | { type: "deselect"; figure?: number }
  | { type: "kind"; kind: string }
  | { type: "circle"; figures: readonly Figure[] }
  | { type: "delete-selected" }
  | { type: "delete"; id: string }
  | { type: "load"; painting: Painting }
  | { type: "undo" | "redo" | "clear" };

const NONE: ReadonlySet<string> = new Set();

export const initPainter = (figureCount: number): PainterState => ({
  now: { bubbles: Array.from({ length: figureCount }, () => []), order: [] },
  past: [],
  future: [],
  selection: Array.from({ length: figureCount }, () => NONE),
  activeKind: KIND_COLORS[0].id,
  nextId: 1,
});

/** Record a new painting, forgetting kinds that are no longer used. */
function commit(s: PainterState, bubbles: Painting["bubbles"], order: readonly string[]): PainterState {
  const used = new Set(bubbles.flat().map((b) => b.kind));
  return {
    ...s,
    now: { bubbles, order: order.filter((k) => used.has(k)) },
    past: [...s.past, s.now],
    future: [],
    selection: s.selection.map(() => NONE),
  };
}

function remove(s: PainterState, gone: (b: Bubble, figure: number) => boolean): PainterState {
  const bubbles = s.now.bubbles.map((bs, i) => bs.filter((b) => !gone(b, i)));
  const changed = bubbles.some((bs, i) => bs.length !== s.now.bubbles[i].length);
  return changed ? commit(s, bubbles, s.now.order) : s;
}

const withSelection = (s: PainterState, figure: number, keys: ReadonlySet<string>): PainterState => ({
  ...s,
  selection: s.selection.map((old, i) => (i === figure ? keys : old)),
});

export function painterReducer(s: PainterState, a: PainterAction): PainterState {
  switch (a.type) {
    case "toggle": {
      const keys = new Set(s.selection[a.figure]);
      if (!keys.delete(a.key)) keys.add(a.key);
      return withSelection(s, a.figure, keys);
    }
    case "add":
      return withSelection(s, a.figure, new Set([...s.selection[a.figure], ...a.keys]));
    case "deselect":
      return { ...s, selection: s.selection.map((old, i) => (a.figure === undefined || a.figure === i ? NONE : old)) };
    case "kind":
      return { ...s, activeKind: a.kind };
    case "circle": {
      if (s.selection.every((keys) => keys.size === 0)) return s;
      let nextId = s.nextId;
      const bubbles = s.now.bubbles.map((old, i) => {
        const keys = s.selection[i];
        const dots = a.figures[i].filter((d) => keys.has(keyOf(d)));
        if (dots.length === 0) return old;
        // Circling exactly the same dots again just changes their color.
        const others = old.filter((b) => b.dots.length !== dots.length || !b.dots.every((d) => keys.has(keyOf(d))));
        return [...others, { id: `g${nextId++}`, kind: s.activeKind, dots }];
      });
      return { ...commit(s, bubbles, [...new Set([...s.now.order, s.activeKind])]), nextId };
    }
    case "delete-selected":
      return remove(s, (b, i) => b.dots.some((d) => s.selection[i].has(keyOf(d))));
    case "delete":
      return remove(s, (b) => b.id === a.id);
    case "load":
      // Keep the same object, so the caller can tell which painting is on the board.
      return a.painting === s.now ? s : { ...commit(s, [], []), now: a.painting };
    case "clear":
      return s.now.bubbles.some((bs) => bs.length > 0)
        ? commit(
            s,
            s.now.bubbles.map(() => []),
            [],
          )
        : { ...s, selection: s.selection.map(() => NONE) };
    case "undo": {
      const now = s.past.at(-1);
      return now ? { ...s, now, past: s.past.slice(0, -1), future: [s.now, ...s.future] } : s;
    }
    case "redo": {
      const [now, ...future] = s.future;
      return now ? { ...s, now, past: [...s.past, s.now], future } : s;
    }
  }
}

/** Everything a student does with the circling tools. Remount (with a key) to start on new figures. */
export function usePainter(figures: readonly Figure[]) {
  const [state, dispatch] = useReducer(painterReducer, figures.length, initPainter);
  const actions = useMemo(
    () => ({
      toggle: (figure: number, key: string) => dispatch({ type: "toggle", figure, key }),
      addToSelection: (figure: number, keys: readonly string[]) => dispatch({ type: "add", figure, keys }),
      deselect: (figure?: number) => dispatch({ type: "deselect", figure }),
      setKind: (kind: string) => dispatch({ type: "kind", kind }),
      /** Circles what's selected with the active color: one group per figure. */
      circle: () => dispatch({ type: "circle", figures }),
      deleteSelected: () => dispatch({ type: "delete-selected" }),
      deleteBubble: (id: string) => dispatch({ type: "delete", id }),
      load: (painting: Painting) => dispatch({ type: "load", painting }),
      undo: () => dispatch({ type: "undo" }),
      redo: () => dispatch({ type: "redo" }),
      clear: () => dispatch({ type: "clear" }),
    }),
    [figures],
  );
  const isSelected = (b: Bubble, i: number) => b.dots.some((d) => state.selection[i].has(keyOf(d)));
  return {
    painting: state.now,
    selection: state.selection,
    activeKind: state.activeKind,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    hasSelection: state.selection.some((keys) => keys.size > 0),
    canDelete: state.now.bubbles.some((bs, i) => bs.some((b) => isSelected(b, i))),
    ...actions,
  };
}

export type Painter = ReturnType<typeof usePainter>;
