import { useState } from "react";
import { HintButton } from "../../components/puzzles";
import { ALREADY_SENT, WhyButton } from "../../components/why";
import type { PracticeProps } from "../../core/practice";
import { Board, Tray } from "./Board";
import { hintsFor } from "./hints";
import { cellsOf, type Crossing } from "./logic";
import { Done, marksFor, Progress } from "./Play";
import type { FactsResponse } from "./practice";
import { S } from "./strings";
import { useNumbers } from "./useNumbers";

/** One problem from a practice set. Nothing is marked until every square is filled and the whole puzzle is sent. */
export function PracticeGame({ practice }: { practice: PracticeProps<Crossing, FactsResponse> }) {
  const { problem: grid, over } = practice;
  /** The facts that have been sent and haven't changed since. */
  const [sent, setSent] = useState<readonly boolean[]>(grid.statements.map(() => false));
  const [taken, setTaken] = useState<string[]>([]);
  const board = useNumbers(grid, {
    onChange: (cell) => setSent(sent.map((s, i) => s && !cellsOf(grid, grid.statements[i]).includes(cell))),
  });
  const marks = marksFor(grid, board).map((m, i) => (sent[i] ? m : null));
  const numbers = board.mine.map((cell) => board.filled[cell] as number | null);
  const hint = hintsFor(grid, board.filled).find((h) => !taken.includes(h)) ?? null;

  return (
    <>
      <div className="cf-ask">
        <p className="cf-question">{S.ask}</p>
        <p>{S.rule}</p>
      </div>
      <div className="cf-board">
        <Board grid={grid} board={board} marks={marks} disabled={over} />
        <Tray grid={grid} board={board} disabled={over} />
      </div>
      <div className="cf-side">
        {over ? (
          <div role="status">
            <Done grid={grid} />
          </div>
        ) : (
          <>
            <div role="status">
              <Progress board={board} />
            </div>
            <div className="cf-row">
              <button
                type="button"
                disabled={numbers.every((n) => n === null)}
                onClick={() => {
                  board.restart();
                  setSent(sent.map(() => false));
                }}
              >
                {S.restart}
              </button>
              <WhyButton
                className="primary"
                why={numbers.includes(null) ? S.fillAll : sent.every(Boolean) && ALREADY_SENT}
                onClick={() => {
                  setSent(sent.map(() => true));
                  practice.submit({ numbers: numbers as number[] });
                }}
              >
                {S.send}
              </WhyButton>
              <HintButton
                hint={hint}
                onTake={() => {
                  setTaken([...taken, hint!]);
                  practice.useHint();
                }}
              />
            </div>
          </>
        )}
      </div>
    </>
  );
}
