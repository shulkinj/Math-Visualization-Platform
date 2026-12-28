import { useState, type ReactNode } from "react";
import { HintButton } from "../../components/puzzles";
import { Board, Tray, type Mark } from "./Board";
import { hintsFor } from "./hints";
import { cellsOf, isSolved, judge, placesOf, solve, type Crossing } from "./logic";
import { S } from "./strings";
import { useNumbers, type NumbersState } from "./useNumbers";
import { nameOf, write } from "./write";

export const marksFor = (grid: Crossing, board: NumbersState): Mark[] =>
  judge(grid, board.filled).map((v) => (v === null ? null : v === "right" ? "right" : "wrong"));

export function Progress({ board }: { board: NumbersState }) {
  const count = board.mine.filter((cell) => board.filled[cell] !== null).length;
  return <p className="cf-dim">{S.filled(count, board.mine.length)}</p>;
}

export function Done({ grid }: { grid: Crossing }) {
  const [{ parts, total }] = solve(grid);
  return <p className="pz-said right-tone">{S.done(...parts, total)}</p>;
}

/** A puzzle beside a question. Each fact says whether it's true as soon as it's full. */
export function Try({ grid, start }: { grid: Crossing; start?: readonly number[] }) {
  const board = useNumbers(grid, { start });
  return (
    <div className="cf-board">
      <Board grid={grid} board={board} marks={marksFor(grid, board)} />
      <Tray grid={grid} board={board} />
    </div>
  );
}

/** What's wrong with a fact that the last number finished, if anything is. */
function Said({ grid, board, latest }: { grid: Crossing; board: NumbersState; latest: number }) {
  const { filled } = board;
  const verdicts = judge(grid, filled);
  const i = grid.statements.findIndex(
    (s, k) => cellsOf(grid, s).includes(latest) && (verdicts[k] === "false" || verdicts[k] === "twice"),
  );
  if (i < 0) return verdicts.every((v) => v === "right") ? <p className="pz-said wrong-tone">{S.tooMany}</p> : null;
  const s = grid.statements[i];
  const [left, right, answer] = placesOf(grid, s).map((p) => filled[p] as number);
  return (
    <p className="pz-said wrong-tone">
      {nameOf(grid, s)}:{" "}
      {verdicts[i] === "twice" ? S.twice(write(grid, s, filled)) : S.isFalse(left, s.sign, right, answer)}
    </p>
  );
}

/** A whole puzzle to explore, with nothing scored. */
export function Play({ grid, heading, children }: { grid: Crossing; heading: ReactNode; children: ReactNode }) {
  const [latest, setLatest] = useState<number | null>(null);
  const [taken, setTaken] = useState<string[]>([]);
  const board = useNumbers(grid, { onChange: setLatest });
  const done = isSolved(grid, board.filled);
  const hint = hintsFor(grid, board.filled).find((h) => !taken.includes(h)) ?? null;
  return (
    <>
      <div className="cf-ask">{heading}</div>
      <div className="cf-board">
        <Board grid={grid} board={board} marks={marksFor(grid, board)} />
        <Tray grid={grid} board={board} />
      </div>
      <div className="cf-side">
        <div className="cf-result" role="status">
          {done ? (
            <Done grid={grid} />
          ) : (
            <>
              <Progress board={board} />
              {latest !== null && <Said grid={grid} board={board} latest={latest} />}
            </>
          )}
        </div>
        <div className="cf-row">
          <button
            type="button"
            disabled={board.mine.every((cell) => board.filled[cell] === null)}
            onClick={() => {
              board.restart();
              setLatest(null);
            }}
          >
            {S.restart}
          </button>
          {!done && <HintButton hint={hint} onTake={() => setTaken([...taken, hint!])} />}
        </div>
        {children}
      </div>
    </>
  );
}
