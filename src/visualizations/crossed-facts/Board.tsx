import type { CSSProperties } from "react";
import { NumberTray, useSquares } from "../../components/puzzles";
import { useStageSize } from "../../components/Stage";
import { cellsOf, rowsOf, type Crossing } from "./logic";
import { S } from "./strings";
import type { NumbersState } from "./useNumbers";
import { show, SIGNS, write } from "./write";

export type Mark = "right" | "wrong" | null;

/** How wide the gap between two squares is, with a sign in it. Squares are 1. */
const GAP = 0.6;
const track = (squares: number) => Array.from({ length: squares }, () => "1em").join(` ${GAP}em `);
const across = (squares: number) => squares + GAP * (squares - 1);

/** How big one square can be. Never under 44 px, because squares are pressed. */
function useSquare(cols: number, rows: number) {
  const { width, height, tall } = useStageSize();
  // Under it are the numbers to choose from.
  const [w, h] = tall ? [width - 40, height * 0.55] : [width * 0.5, height - 130];
  return Math.max(44, Math.min(w / across(cols), h / across(rows), 84));
}

const size = (n: number | null | undefined) => (show(n).length > 3 ? " longer" : show(n).length > 2 ? " long" : "");

/** Four facts that cross. The squares with a number showing can't be changed. */
export function Board({
  grid,
  board,
  marks = [],
  disabled = false,
}: {
  grid: Crossing;
  board: NumbersState;
  /** One for each statement, at its end. */
  marks?: readonly Mark[];
  disabled?: boolean;
}) {
  const { cols, statements } = grid;
  const rows = rowsOf(grid);
  const { filled, mine } = board;
  const { squareProps } = useSquares({ cols, count: rows * cols, skip: (cell) => !mine.includes(cell) });
  const place = (cell: number): CSSProperties => ({
    gridRow: 2 * Math.floor(cell / cols) + 1,
    gridColumn: 2 * (cell % cols) + 1,
  });
  return (
    <div
      className="cf-grid"
      role="group"
      aria-label={S.board}
      style={{ fontSize: useSquare(cols, rows), gridTemplateColumns: track(cols), gridTemplateRows: track(rows) }}
    >
      {statements.map((s, i) => {
        const cells = cellsOf(grid, s);
        const [row, column] = [2 * Math.floor(s.at / cols) + 1, 2 * (s.at % cols) + 1];
        const between = (step: number): CSSProperties =>
          s.down ? { gridRow: row + step, gridColumn: column } : { gridRow: row, gridColumn: column + step };
        const mark = marks[i] ?? null;
        const lit = !disabled && cells.includes(board.at);
        const signs = s.first ? (["=", s.sign] as const) : ([s.sign, "="] as const);
        return (
          <div key={i} className="cf-fact" role="group" aria-label={S.fact(grid, s, write(grid, s, filled), mark)}>
            <div
              className={`cf-track ${s.down ? "down" : "across"}${lit ? " lit" : ""}${mark ? ` ${mark}` : ""}`}
              style={
                s.down
                  ? { gridRow: `${row} / span 5`, gridColumn: column }
                  : { gridRow: row, gridColumn: `${column} / span 5` }
              }
            />
            {signs.map((sign, k) => (
              <span key={k} className="cf-sign" style={between(2 * k + 1)}>
                <span>{SIGNS[sign].text}</span>
              </span>
            ))}
            {mark && <span className={`cf-mark ${mark} ${s.down ? "down" : "across"}`} style={place(cells[2])} />}
          </div>
        );
      })}
      {filled.map((n, cell) => {
        if (n === undefined) return null;
        if (!mine.includes(cell))
          return (
            <span key={cell} className="cf-square given" style={place(cell)}>
              <span className={`cf-n${size(n)}`}>{show(n)}</span>
            </span>
          );
        const chosen = !disabled && cell === board.at;
        return (
          <button
            key={cell}
            type="button"
            {...squareProps(cell)}
            className={`cf-square${n === null ? " empty" : ""}${chosen ? " chosen" : ""}`}
            style={place(cell)}
            aria-label={`${S.square(Math.floor(cell / cols), cell % cols)}: ${n === null ? S.empty : show(n)}`}
            aria-pressed={chosen}
            aria-disabled={disabled}
            onClick={() => !disabled && board.select(cell)}
          >
            {n !== null && <span className={`cf-n${size(n)}`}>{show(n)}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** The numbers to choose from. The one in the chosen square is pressed, and pressing it again takes it out. */
export function Tray({
  grid: { tray },
  board,
  disabled = false,
}: {
  grid: Crossing;
  board: NumbersState;
  disabled?: boolean;
}) {
  const picked = tray.indexOf(board.filled[board.at] ?? NaN);
  return (
    <div className="cf-tray">
      <NumberTray
        label={S.tray}
        pieces={tray.map((n) => ({ text: show(n) }))}
        picked={picked < 0 ? null : picked}
        onPick={(i) => board.put(i === null ? null : tray[i])}
        disabled={disabled}
      />
    </div>
  );
}
