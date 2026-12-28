import { useState } from "react";
import { HintButton } from "../../components/puzzles";
import type { PracticeProps } from "../../core/practice";
import { Board } from "./Board";
import { hintsFor } from "./hints";
import { explore, type Errands } from "./logic";
import type { ErrandsResponse } from "./practice";
import { reasonWhy, S } from "./strings";

/** One problem from a practice set. Any circle can come next, and nothing is marked until the whole route is sent. */
export function PracticeGame({ practice }: { practice: PracticeProps<Errands, ErrandsResponse> }) {
  const { problem: puzzle, over } = practice;
  const [path, setPath] = useState<number[]>([]);
  /** The route on the board has been sent, and hasn't changed since. */
  const [sent, setSent] = useState(false);
  const [lines, setLines] = useState(false);
  const [taken, setTaken] = useState<string[]>([]);

  const go = (to: number[]) => {
    setPath(to);
    setSent(false);
  };
  const onClick = (s: number) => {
    if (s === puzzle.knight) return go([]);
    go(path.includes(s) ? path.slice(0, path.indexOf(s) + 1) : [...path, s]);
  };
  const hint = hintsFor(puzzle, path).find((h) => !taken.includes(h.text)) ?? null;
  const impossible = over && explore(puzzle).routes.length === 0;

  return (
    <>
      <Board
        puzzle={puzzle}
        path={path}
        onClick={onClick}
        lines={lines || impossible}
        marked={over && !impossible ? "right" : sent ? "wrong" : null}
        disabled={over}
      />
      <div className="kn-side">
        <p className="kn-question">{S.practice.ask}</p>
        <p>
          {S.rule} {puzzle.last !== undefined && S.flag}
          {puzzle.maybe && S.practice.maybe}
        </p>
        {over ? (
          <p className="pz-said right-tone" role="status">
            {impossible ? `${S.proved} ${reasonWhy(puzzle)}` : S.only}
          </p>
        ) : (
          <>
            <p className="kn-dim" role="status">
              {path.length ? S.going(path.length, puzzle.circles.length) : S.start}
            </p>
            <div className="kn-row">
              <button type="button" disabled={path.length === 0} onClick={() => go(path.slice(0, -1))}>
                {S.undo}
              </button>
              <button type="button" disabled={path.length === 0} onClick={() => go([])}>
                {S.restart}
              </button>
              <button
                type="button"
                className="primary"
                disabled={path.length === 0 || sent}
                onClick={() => {
                  setSent(true);
                  practice.submit({ path });
                }}
              >
                {S.practice.send}
              </button>
              {puzzle.maybe && (
                <button type="button" onClick={() => practice.submit({ cannot: true })}>
                  {S.cannot}
                </button>
              )}
            </div>
            <HintButton
              hint={hint?.text ?? null}
              onTake={() => {
                setTaken([...taken, hint!.text]);
                if (hint!.lines) setLines(true);
                practice.useHint();
              }}
            />
          </>
        )}
      </div>
    </>
  );
}
