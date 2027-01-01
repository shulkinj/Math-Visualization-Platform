import { useState } from "react";
import { HintButton } from "../../components/puzzles";
import { ALREADY_SENT, WhyButton } from "../../components/why";
import type { PracticeProps } from "../../core/practice";
import { Board } from "./Board";
import { hintsFor } from "./hints";
import { GROUPS, isFull, LAST, type Fact, type Sums } from "./logic";
import { Progress } from "./Play";
import type { SumsResponse } from "./practice";
import { S } from "./strings";
import { useBoard } from "./useBoard";

const NOT_SENT = Array.from({ length: GROUPS + 1 }, () => false);

/**
 * One problem from a practice set. Any two numbers join up to make the one that was chosen, and nothing says whether
 * they really do until every group is done and sent.
 */
export function PracticeGame({ practice }: { practice: PracticeProps<Sums, SumsResponse> }) {
  const { problem: puzzle, over } = practice;
  /** The groups that have been sent and haven't changed since. */
  const [sent, setSent] = useState(NOT_SENT);
  const [on, setOn] = useState<number | null>(null);
  const [taken, setTaken] = useState<string[]>([]);
  const board = useBoard(puzzle, {
    onChange: (g) => {
      setOn(g);
      setSent(sent.map((s, i) => s && i !== g && i !== LAST));
    },
  });
  const { facts } = board;

  const fourRight = puzzle.groups.every((_, g) => board.isRight(g));
  const marks = sent.map((s, g) => {
    // The last group can't be judged while the numbers in it are wrong.
    if (!s || (g === LAST && !fourRight)) return null;
    return board.isRight(g) ? "right" : "wrong";
  });
  const hint = hintsFor(puzzle, facts).find((h) => !taken.includes(h)) ?? null;

  return (
    <>
      <div className="os-ask">
        <p className="os-question">{puzzle.times ? S.askTimes : S.ask}</p>
        <p>{puzzle.times ? S.lastTimes : S.lastRule}</p>
      </div>
      <div className="os-board">
        <Board puzzle={puzzle} board={board} marks={marks} asking disabled={over} />
      </div>
      <div className="os-side">
        {over ? (
          <p className="pz-said right-tone" role="status">
            {S.done(board.numbersIn(LAST)[facts[LAST][0]!])}
          </p>
        ) : (
          <>
            <div role="status">
              {marks.includes("wrong") && facts.every(isFull) ? (
                <p className="os-dim">{S.fix}</p>
              ) : (
                <Progress puzzle={puzzle} board={board} on={on} asking />
              )}
            </div>
            <div className="os-row">
              <button
                type="button"
                disabled={facts.every((f) => f[0] === null)}
                onClick={() => {
                  board.restart();
                  setSent(NOT_SENT);
                }}
              >
                {S.restart}
              </button>
              <WhyButton
                className="primary"
                why={!facts.every(isFull) ? S.fillAll : sent.every(Boolean) && ALREADY_SENT}
                onClick={() => {
                  setSent(sent.map(() => true));
                  practice.submit({ facts: facts as Fact[] });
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
