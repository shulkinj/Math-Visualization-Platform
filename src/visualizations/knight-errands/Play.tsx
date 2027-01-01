import { useState, type ReactNode } from "react";
import { HintButton } from "../../components/puzzles";
import { Board } from "./Board";
import { hintsFor } from "./hints";
import { explore, isMove, type Errands } from "./logic";
import { reasonWhy, S } from "./strings";

type Said = { text: string; tone: "right-tone" | "wrong-tone" };

/**
 * Exploring a puzzle: click circles to move, and go back as often as you like. Nothing is scored, and a click that
 * isn't a knight's move just doesn't work. Another puzzle starts from the beginning, and leaves `children` as they are.
 */
export function Play({
  puzzle,
  lines,
  lit,
  canShowLines = false,
  heading,
  hints = false,
  children,
}: {
  puzzle: Errands;
  lines: boolean;
  lit?: readonly number[];
  canShowLines?: boolean;
  heading?: ReactNode;
  hints?: boolean;
  /** What goes beside the board, under its buttons. */
  children?: ReactNode;
}) {
  const [path, setPath] = useState<number[]>([]);
  const [said, setSaid] = useState<Said | null>(null);
  const [refused, setRefused] = useState<{ square: number; n: number } | null>(null);
  const [shown, setShown] = useState(false);
  const [taken, setTaken] = useState<string[]>([]);
  const [was, setWas] = useState(puzzle);
  if (was !== puzzle) {
    setWas(puzzle);
    setPath([]);
    setSaid(null);
    setRefused(null);
    setShown(false);
    setTaken([]);
  }
  const { size, knight, circles, last, maybe } = puzzle;
  const left = circles.length - path.length;
  const done = left === 0;
  const moves = circles.filter(
    (c) => !path.includes(c) && isMove(size, path.at(-1) ?? knight, c) && (c !== last || left === 1),
  );

  const go = (to: number[]) => {
    setPath(to);
    setSaid(null);
    setRefused(null);
  };
  const refuse = (square: number, text: string) => {
    setRefused((r) => ({ square, n: (r?.n ?? 0) + 1 }));
    setSaid({ text, tone: "wrong-tone" });
  };
  const onClick = (s: number) => {
    if (s === knight) return go([]);
    if (path.includes(s)) return go(path.slice(0, path.indexOf(s) + 1));
    if (!isMove(size, path.at(-1) ?? knight, s)) return refuse(s, S.notAMove);
    if (s === last && left > 1) return refuse(s, S.tooEarly);
    go([...path, s]);
  };
  const hint = hintsFor(puzzle, path).find((h) => !taken.includes(h.text)) ?? null;
  const cannot = () =>
    setSaid(
      explore(puzzle).routes.length > 0
        ? { text: S.can, tone: "wrong-tone" }
        : { text: `${S.proved} ${reasonWhy(puzzle)}`, tone: "right-tone" },
    );
  const now: Said | null = done ? { text: S.done, tone: "right-tone" } : said;

  return (
    <>
      <Board
        puzzle={puzzle}
        path={path}
        onClick={onClick}
        onMiss={() => setSaid({ text: S.circlesOnly, tone: "wrong-tone" })}
        lines={lines || shown}
        lit={lit}
        refused={refused}
      />
      <div className="kn-side">
        {heading}
        <div className="kn-status" role="status">
          {now ? (
            <p className={`pz-said ${now.tone}`}>{now.text}</p>
          ) : moves.length === 0 ? (
            <p className="pz-said wrong-tone">{S.stuck(left)}</p>
          ) : (
            <p className="kn-dim">{path.length ? S.going(path.length, circles.length) : S.start}</p>
          )}
        </div>
        <div className="kn-row">
          <button type="button" disabled={path.length === 0} onClick={() => go(path.slice(0, -1))}>
            {S.undo}
          </button>
          <button type="button" disabled={path.length === 0} onClick={() => go([])}>
            {S.restart}
          </button>
          {canShowLines && !lines && (
            <button type="button" aria-pressed={shown} onClick={() => setShown(!shown)}>
              {shown ? S.hideLines : S.showLines}
            </button>
          )}
          {maybe && hints && (
            <button type="button" onClick={cannot}>
              {S.cannot}
            </button>
          )}
        </div>
        {hints && !done && (
          <HintButton
            hint={hint?.text ?? null}
            onTake={() => {
              setTaken([...taken, hint!.text]);
              if (hint!.lines) setShown(true);
            }}
          />
        )}
        {children}
      </div>
    </>
  );
}
