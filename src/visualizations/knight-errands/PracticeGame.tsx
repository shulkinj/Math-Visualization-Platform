import { useState } from "react";
import { HintButton } from "../../components/puzzles";
import { ALREADY_SENT, WhyButton } from "../../components/why";
import type { PracticeProps } from "../../core/practice";
import { Board } from "./Board";
import { hintsFor } from "./hints";
import { explore, isMove, type Errands } from "./logic";
import type { ErrandsResponse } from "./practice";
import { reasonWhy, S } from "./strings";

/** One problem from a practice set. Only a knight's move works. Nothing else is marked until the route is sent. */
export function PracticeGame({ practice }: { practice: PracticeProps<Errands, ErrandsResponse> }) {
  const { problem: puzzle, over } = practice;
  const [path, setPath] = useState<number[]>([]);
  /** The route on the board has been sent, and hasn't changed since. */
  const [sent, setSent] = useState(false);
  /** The last click, when it wasn't a knight's move. */
  const [refused, setRefused] = useState<{ square: number | null; n: number } | null>(null);
  const [lines, setLines] = useState(false);
  const [taken, setTaken] = useState<string[]>([]);

  const go = (to: number[]) => {
    setPath(to);
    setSent(false);
    setRefused(null);
  };
  const onClick = (s: number) => {
    if (s === puzzle.knight) return go([]);
    if (path.includes(s)) return go(path.slice(0, path.indexOf(s) + 1));
    if (!isMove(puzzle.size, path.at(-1) ?? puzzle.knight, s))
      return setRefused({ square: s, n: (refused?.n ?? 0) + 1 });
    go([...path, s]);
  };
  const hint = hintsFor(puzzle, path).find((h) => !taken.includes(h.text)) ?? null;
  const impossible = over && explore(puzzle).routes.length === 0;

  return (
    <>
      <Board
        puzzle={puzzle}
        path={path}
        onClick={onClick}
        onMiss={() => setRefused({ square: null, n: (refused?.n ?? 0) + 1 })}
        lines={lines || impossible}
        refused={refused}
        right={over && !impossible}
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
            <div className="kn-status" role="status">
              {refused ? (
                <p className="pz-said wrong-tone">{refused.square === null ? S.circlesOnly : S.notAMove}</p>
              ) : (
                <p className="kn-dim">{path.length ? S.going(path.length, puzzle.circles.length) : S.start}</p>
              )}
            </div>
            <div className="kn-row">
              <button type="button" disabled={path.length === 0} onClick={() => go(path.slice(0, -1))}>
                {S.undo}
              </button>
              <button type="button" disabled={path.length === 0} onClick={() => go([])}>
                {S.restart}
              </button>
              <WhyButton
                className="primary"
                why={path.length === 0 ? S.start : sent && ALREADY_SENT}
                onClick={() => {
                  setSent(true);
                  practice.submit({ path });
                }}
              >
                {S.practice.send}
              </WhyButton>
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
