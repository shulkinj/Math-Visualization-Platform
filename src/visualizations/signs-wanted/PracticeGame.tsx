import { useState } from "react";
import { HintButton } from "../../components/puzzles";
import { ALREADY_SENT, WhyButton } from "../../components/why";
import type { PracticeProps } from "../../core/practice";
import { Board, Tray } from "./Board";
import { hintsFor } from "./hints";
import { circlesIn, judge, linesOf, type Grid } from "./logic";
import { Progress } from "./Play";
import type { SignsResponse } from "./practice";
import { S } from "./strings";
import { useSigns } from "./useSigns";

/** One problem from a practice set. Nothing is marked until every circle is filled and the whole puzzle is sent. */
export function PracticeGame({ practice }: { practice: PracticeProps<Grid, SignsResponse> }) {
  const { problem: grid, over } = practice;
  const lines = linesOf(grid);
  /** The lines that have been sent and haven't changed since. */
  const [sent, setSent] = useState<readonly boolean[]>(lines.map(() => false));
  const [taken, setTaken] = useState<string[]>([]);
  const board = useSigns(circlesIn(grid), {
    onChange: (circle) => setSent(sent.map((s, l) => s && !lines[l].circles.includes(circle))),
  });
  const right = judge(grid, board.signs);
  const marks = sent.map((s, l) => (s ? (right[l] ? "right" : "wrong") : null));
  const hint = hintsFor(grid, board.signs).find((h) => !taken.includes(h)) ?? null;

  return (
    <>
      <div className="sw-ask">
        <p className="sw-question">{S.ask}</p>
        <p>{S.rule}</p>
      </div>
      <div className="sw-board">
        <Board grid={grid} board={board} marks={marks} disabled={over} />
        <Tray board={board} grid={grid} disabled={over} />
      </div>
      <div className="sw-side">
        {over ? (
          <p className="pz-said right-tone" role="status">
            {S.done}
          </p>
        ) : (
          <>
            <div role="status">
              <Progress grid={grid} board={board} />
            </div>
            <div className="sw-row">
              <button
                type="button"
                disabled={board.signs.every((s) => s === null)}
                onClick={() => {
                  board.restart();
                  setSent(lines.map(() => false));
                }}
              >
                {S.restart}
              </button>
              <WhyButton
                className="primary"
                why={board.signs.includes(null) ? S.fillAll : sent.every(Boolean) && ALREADY_SENT}
                onClick={() => {
                  setSent(lines.map(() => true));
                  practice.submit({ signs: board.signs.join("") });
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
