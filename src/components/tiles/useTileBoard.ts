import { useCallback, useMemo, useState } from "react";
import { makeTile, type Pos, type Tile } from "../../core/tiles";

interface History {
  past: Tile[][];
  present: Tile[];
  future: Tile[][];
}

export interface TileBoardState {
  tiles: Tile[];
  /** Replace all tiles (one undo step). Pass this as TileBoard's onChange. */
  set: (tiles: Tile[]) => void;
  add: (kind: string, pos: Pos, rotated?: boolean) => void;
  move: (id: string, pos: Pos) => void;
  rotate: (id: string) => void;
  remove: (id: string) => void;
  clear: () => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

const LIMIT = 200;

/** Tiles on a board, with undo and redo. Remount (change the key) to start over with new tiles. */
export function useTileBoard(initial: Tile[] = []): TileBoardState {
  const [h, setH] = useState<History>({ past: [], present: initial, future: [] });

  const update = useCallback((f: (tiles: Tile[]) => Tile[]) => {
    setH((s) => {
      const next = f(s.present);
      if (next === s.present) return s;
      return { past: [...s.past, s.present].slice(-LIMIT), present: next, future: [] };
    });
  }, []);

  return useMemo(
    () => ({
      tiles: h.present,
      set: (tiles) => update(() => tiles),
      add: (kind, pos, rotated = false) => update((ts) => [...ts, makeTile(kind, pos, rotated)]),
      move: (id, pos) => update((ts) => ts.map((t) => (t.id === id ? { ...t, pos } : t))),
      rotate: (id) => update((ts) => ts.map((t) => (t.id === id ? { ...t, rotated: !t.rotated } : t))),
      remove: (id) => update((ts) => ts.filter((t) => t.id !== id)),
      clear: () => update((ts) => (ts.length ? [] : ts)),
      undo: () =>
        setH((s) =>
          s.past.length
            ? { past: s.past.slice(0, -1), present: s.past[s.past.length - 1], future: [s.present, ...s.future] }
            : s,
        ),
      redo: () =>
        setH((s) =>
          s.future.length ? { past: [...s.past, s.present], present: s.future[0], future: s.future.slice(1) } : s,
        ),
      canUndo: h.past.length > 0,
      canRedo: h.future.length > 0,
    }),
    [h, update],
  );
}
