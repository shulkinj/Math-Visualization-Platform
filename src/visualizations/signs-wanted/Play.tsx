import { useState, type ReactNode } from "react";
import { HintButton } from "../../components/puzzles";
import { Board, OneLine, Tray, type Mark } from "./Board";
import { hintsFor } from "./hints";
import { circlesIn, isTrue, judge, linesOf, signsIn, type Grid } from "./logic";
import { Scale } from "./Scale";
import { S } from "./strings";
import { useSigns, type SignsState } from "./useSigns";
import { lineName, write } from "./write";

/** One line on the scale, to try any signs at all. It remembers each way that works. */
export function Weigh({ numbers, start }: { numbers: readonly number[]; start?: string }) {
  const board = useSigns(numbers.length - 1, { start });
  const [found, setFound] = useState<string[]>([]);
  const full = !board.signs.includes(null);
  const right = isTrue(numbers, board.signs);
  const text = write(numbers, board.signs);
  if (right && !found.includes(text)) setFound([...found, text]);
  return (
    <div className="sw-board one">
      <Scale numbers={numbers} signs={board.signs} />
      <OneLine numbers={numbers} board={board} />
      <Tray board={board} grid={{}} />
      <div className="sw-result">
        <div role="status">
          {full && <p className={`pz-said ${right ? "right-tone" : "wrong-tone"}`}>{S.judge(numbers, board.signs)}</p>}
        </div>
        {found.length > 0 && (
          <p className="sw-dim">
            {S.found}{" "}
            {found.map((f, i) => (
              <span key={f} className="sw-found">
                {f}
                {i < found.length - 1 && ","}{" "}
              </span>
            ))}
          </p>
        )}
      </div>
    </div>
  );
}

const marksFor = (grid: Grid, board: SignsState): Mark[] =>
  judge(grid, board.signs).map((ok) => (ok === null ? null : ok ? "right" : "wrong"));

/** What the student has done so far, and which circle is next. */
export function Progress({ grid, board }: { grid: Grid; board: SignsState }) {
  const size = grid.rows.length;
  const count = board.signs.filter((s) => s !== null).length;
  const full = count === circlesIn(grid);
  return (
    <p className="sw-dim">
      {S.filled(count, circlesIn(grid))} {!full && S.next(Math.floor(board.at / size), board.at % size)}
    </p>
  );
}

/** A puzzle beside a question. Each line says whether it's true as soon as it's full. */
export function Try({ grid, start }: { grid: Grid; start?: string }) {
  const board = useSigns(circlesIn(grid), { start });
  return (
    <div className="sw-board">
      <Board grid={grid} board={board} marks={marksFor(grid, board)} />
      <Tray board={board} grid={grid} />
    </div>
  );
}

/** A whole puzzle to explore, with nothing scored. */
export function Play({ grid, heading, children }: { grid: Grid; heading: ReactNode; children: ReactNode }) {
  const [latest, setLatest] = useState<number | null>(null);
  const [taken, setTaken] = useState<string[]>([]);
  const board = useSigns(circlesIn(grid), { onChange: setLatest });
  const marks = marksFor(grid, board);
  const done = marks.every((m) => m === "right");
  // The sign that was just placed can finish two lines. Say what's wrong with one of them.
  const wrong = linesOf(grid).find((l) => latest !== null && l.circles.includes(latest) && marks[l.id] === "wrong");
  const hint = hintsFor(grid, board.signs).find((h) => !taken.includes(h)) ?? null;
  return (
    <>
      <div className="sw-ask">{heading}</div>
      <div className="sw-board">
        <Board grid={grid} board={board} marks={marks} />
        <Tray board={board} grid={grid} />
      </div>
      <div className="sw-side">
        <div className="sw-result" role="status">
          {done ? (
            <p className="pz-said right-tone">{S.done}</p>
          ) : (
            <>
              <Progress grid={grid} board={board} />
              {wrong && (
                <p className="pz-said wrong-tone">
                  {lineName(wrong)}: {S.judge(wrong.numbers, signsIn(wrong, board.signs))}
                </p>
              )}
            </>
          )}
        </div>
        <div className="sw-row">
          <button
            type="button"
            disabled={board.signs.every((s) => s === null)}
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
