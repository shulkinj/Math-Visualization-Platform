import { motion } from "motion/react";
import { useRef, useState, type PointerEvent } from "react";
import { useSquares } from "../../components/puzzles";
import { useStageSize } from "../../components/Stage";
import { isDark, touch, type Board, type Pair } from "./logic";
import { S } from "./strings";

const W = S.board;
const has = (s: number) => (d: Pair) => d.includes(s);

interface Props {
  board: Board;
  dominoes: readonly Pair[];
  /** Leave out for a board that's only a picture. */
  onChange?: (dominoes: Pair[]) => void;
  /** Clicking a square does this instead of placing dominoes. */
  onSquare?: (square: number) => void;
  /** Shows light and dark squares, with a ring and a dot. */
  colors?: boolean;
  /** Squares joined by a line, in order, as a loop. */
  loop?: readonly number[];
  /** Two squares that don't touch were clicked. */
  onApart?: () => void;
  disabled?: boolean;
  /** How big it may be, as a share of the stage. */
  room?: number;
}

/** A board to cover with dominoes: drag across two squares that touch, or click one and then the other. */
export function DominoBoard({
  board,
  dominoes,
  onChange,
  onSquare,
  colors = false,
  loop,
  onApart,
  disabled = false,
  room = 0.5,
}: Props) {
  const { rows, cols, cut } = board;
  const stage = useStageSize();
  const [chosen, setChosen] = useState<number | null>(null);
  /** The square being dragged from. */
  const from = useRef<number | null>(null);
  /** A click follows the end of a drag, and mustn't choose the square again. */
  const dragged = useRef(false);
  const side = Math.floor(
    Math.min(
      stage.tall ? (stage.width - 28) / cols : (stage.width * 0.5) / cols,
      stage.tall ? (stage.height * room) / rows : (stage.height * (room + 0.32)) / rows,
      78,
    ),
  );
  const live = onChange !== undefined || onSquare !== undefined;
  // Nothing to press may be under 44 pixels.
  const size = live ? Math.max(44, side) : side;
  const { squareProps } = useSquares({ cols, count: rows * cols, skip: (s) => !onSquare && cut.includes(s) });

  const place = (a: number, b: number) => {
    setChosen(null);
    onChange?.([...dominoes, [Math.min(a, b), Math.max(a, b)]]);
  };
  const free = (s: number) => !cut.includes(s) && !dominoes.some(has(s));
  const press = (s: number) => {
    if (disabled) return;
    if (dragged.current) {
      dragged.current = false;
      return;
    }
    if (onSquare) return onSquare(s);
    if (!free(s)) {
      setChosen(null);
      return onChange?.(dominoes.filter((d) => !d.includes(s)));
    }
    if (chosen === null) return setChosen(s);
    if (chosen === s) return setChosen(null);
    if (touch(cols, chosen, s)) return place(chosen, s);
    onApart?.();
    setChosen(s);
  };
  const drag = (e: PointerEvent) => {
    if (from.current === null || disabled) return;
    const at = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-square]");
    const to = at?.dataset.square === undefined ? null : Number(at.dataset.square);
    if (to === null || to === from.current) return;
    if (free(from.current) && free(to) && touch(cols, from.current, to)) {
      place(from.current, to);
      dragged.current = true;
    }
    from.current = null;
  };

  const center = (s: number) => [(s % cols) + 0.5, Math.floor(s / cols) + 0.5] as const;
  return (
    <div
      className={`cbd-board${live ? " live" : ""}`}
      role={live ? "group" : "img"}
      aria-label={W.label(board)}
      style={{ width: size * cols, height: size * rows, gridTemplateColumns: `repeat(${cols}, 1fr)` }}
      onPointerMove={drag}
      onPointerUp={() => (from.current = null)}
      onPointerCancel={() => (from.current = null)}
    >
      {Array.from({ length: rows * cols }, (_, s) => {
        const gone = cut.includes(s);
        const dark = isDark(cols, s);
        const look = `cbd-square${gone ? " gone" : ""}${colors ? (dark ? " dark" : " light") : ""}${chosen === s ? " chosen" : ""}`;
        const mark = colors && !gone && <i aria-hidden="true" />;
        if (!live || (gone && !onSquare))
          return (
            <div key={s} className={look}>
              {mark}
            </div>
          );
        const state = dominoes.some(has(s)) ? W.covered : chosen === s ? W.chosen : gone ? ", cut away" : "";
        return (
          <button
            key={s}
            type="button"
            {...squareProps(s)}
            className={look}
            data-square={s}
            aria-label={W.square(Math.floor(s / cols) + 1, (s % cols) + 1, colors ? dark : null, state)}
            aria-disabled={disabled}
            onPointerDown={(e) => {
              dragged.current = false;
              if (!e.isPrimary || !onChange) return;
              from.current = s;
              // A finger stays with what it pressed, and here it has to reach the next square.
              if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
            }}
            onClick={() => press(s)}
          >
            {mark}
          </button>
        );
      })}
      <svg className="cbd-over" viewBox={`0 0 ${cols} ${rows}`} aria-hidden="true">
        {loop && (
          <motion.polygon
            className="cbd-loop"
            points={loop.map((s) => center(s).join()).join(" ")}
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1.6 }}
          />
        )}
        {dominoes.map(([a, b]) => {
          const [[x1, y1], [x2, y2]] = [center(a), center(b)];
          return (
            <motion.rect
              key={`${a}-${b}`}
              className="cbd-domino"
              x={Math.min(x1, x2) - 0.4}
              y={Math.min(y1, y2) - 0.4}
              width={Math.abs(x1 - x2) + 0.8}
              height={Math.abs(y1 - y2) + 0.8}
              rx={0.16}
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.16 }}
            />
          );
        })}
      </svg>
    </div>
  );
}
