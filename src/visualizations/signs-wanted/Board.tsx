import type { CSSProperties } from "react";
import { NumberTray, useSquares } from "../../components/puzzles";
import { useStageSize } from "../../components/Stage";
import { linesOf, signsFor, signsIn, type Draft, type Grid, type Sign } from "./logic";
import { S } from "./strings";
import type { SignsState } from "./useSigns";
import { show, SIGNS, write } from "./write";

export type Mark = "right" | "wrong" | null;

/** Places count from 1, for the grid: a number, a circle, a number, and so on. */
const place = (row: number, column: number): CSSProperties => ({ gridRow: row, gridColumn: column });

/** Room for the marks at the ends of the lines, in cells. */
const MARKS = 0.5;

/** How big one number or circle can be. Never under 44 px, because the circles are pressed. */
function useCell(cells: number, most: number) {
  const { width, height, tall } = useStageSize();
  // Under it are the signs to choose from.
  const room = tall ? Math.min(width - 24, height * 0.6) : Math.min(height - 100, width * 0.52);
  return Math.max(44, Math.min(room / cells, most));
}

function Circle({
  sign,
  label,
  chosen,
  disabled,
  ...rest
}: {
  sign: Sign | null;
  label: string;
  chosen: boolean;
  disabled: boolean;
  style: CSSProperties;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      {...rest}
      className={`sw-circle${sign ? "" : " empty"}${sign === "=" ? " equals" : ""}${chosen && !disabled ? " chosen" : ""}`}
      aria-label={`${label}: ${sign ? SIGNS[sign].name : S.empty}`}
      aria-pressed={chosen && !disabled}
      aria-disabled={disabled}
    >
      {sign && SIGNS[sign].text}
    </button>
  );
}

/** The signs to choose from. The one in the chosen circle is pressed, and pressing it again takes it out. */
export function Tray({
  board,
  grid,
  disabled = false,
}: {
  board: SignsState;
  grid: { times?: true };
  disabled?: boolean;
}) {
  const all = signsFor(grid);
  const picked = all.indexOf(board.signs[board.at]!);
  return (
    <div className="sw-tray">
      <NumberTray
        label={S.tray}
        pieces={all.map((s) => SIGNS[s])}
        picked={picked < 0 ? null : picked}
        onPick={(i) => board.put(i === null ? null : all[i])}
        disabled={disabled}
      />
    </div>
  );
}

/** Rows and columns of numbers that share the circles where they cross. */
export function Board({
  grid,
  board,
  marks = [],
  disabled = false,
}: {
  grid: Grid;
  board: SignsState;
  /** One for each line, at its end. */
  marks?: readonly Mark[];
  disabled?: boolean;
}) {
  const size = grid.rows.length;
  const cells = 2 * size + 1;
  const cell = useCell(cells + MARKS, 82);
  const { squareProps } = useSquares({ cols: size, count: size * size });
  const lines = linesOf(grid);
  const track = `repeat(${cells}, 1em) ${MARKS}em`;
  return (
    <div
      className="sw-grid"
      role="group"
      aria-label={S.board}
      style={{ fontSize: cell, gridTemplateColumns: track, gridTemplateRows: track }}
    >
      {lines.map((line) => {
        const { id, isRow, at, numbers, circles } = line;
        const mark = marks[id] ?? null;
        const across = 2 * at + 2;
        const lit = !disabled && circles.includes(board.at);
        const whole = isRow
          ? { gridRow: across, gridColumn: `1 / ${cells + 1}` }
          : { gridColumn: across, gridRow: `1 / ${cells + 1}` };
        return (
          <div
            key={id}
            className="sw-line"
            role="group"
            aria-label={S.line(line, write(numbers, signsIn(line, board.signs)), mark)}
          >
            <div
              className={`sw-track ${isRow ? "row" : "column"}${lit ? " lit" : ""}${mark ? ` ${mark}` : ""}`}
              style={whole}
            />
            {numbers.map((n, i) => (
              <span key={i} className="sw-number" style={isRow ? place(across, 2 * i + 1) : place(2 * i + 1, across)}>
                <span className={show(n).length > 2 ? "long" : undefined}>{show(n)}</span>
              </span>
            ))}
            {mark && (
              <span className={`sw-mark ${mark}`} style={isRow ? place(across, cells + 1) : place(cells + 1, across)} />
            )}
          </div>
        );
      })}
      {board.signs.map((sign, i) => {
        const [row, column] = [Math.floor(i / size), i % size];
        return (
          <Circle
            key={i}
            {...squareProps(i)}
            sign={sign}
            label={S.circle(row, column)}
            chosen={i === board.at}
            disabled={disabled}
            style={place(2 * row + 2, 2 * column + 2)}
            onClick={() => !disabled && board.select(i)}
          />
        );
      })}
    </div>
  );
}

/** One line by itself, for the scale. */
export function OneLine({ numbers, board }: { numbers: readonly number[]; board: SignsState }) {
  const cells = 2 * numbers.length - 1;
  const cell = useCell(cells, 68);
  const { squareProps } = useSquares({ cols: numbers.length - 1, count: numbers.length - 1 });
  return (
    <div
      className="sw-grid"
      role="group"
      aria-label={write(numbers, board.signs as Draft)}
      style={{ fontSize: cell, gridTemplateColumns: `repeat(${cells}, 1em)`, gridTemplateRows: "1em" }}
    >
      <div className="sw-track row" style={{ gridRow: 1, gridColumn: "1 / -1" }} />
      {numbers.map((n, i) => (
        <span key={i} className="sw-number" style={place(1, 2 * i + 1)}>
          <span className={show(n).length > 2 ? "long" : undefined}>{show(n)}</span>
        </span>
      ))}
      {board.signs.map((sign, i) => (
        <Circle
          key={i}
          {...squareProps(i)}
          sign={sign}
          label={S.lineCircle(i)}
          chosen={i === board.at}
          disabled={false}
          style={place(1, 2 * i + 2)}
          onClick={() => board.select(i)}
        />
      ))}
    </div>
  );
}
