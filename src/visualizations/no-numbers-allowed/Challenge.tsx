import { useEffect, useState, type ReactNode } from "react";
import {
  ConstructionBoard,
  NextMove,
  StepList,
  Toolbar,
  useConstruction,
  type Construction,
  type Lens,
} from "../../components/constructions";
import { alwaysHolds, givenCount, slipIn, type Goal, type Slip, type Start } from "../../core/constructions";
import { Layout, useBoardSize } from "./Layout";
import { S } from "./strings";
import { placeOf, REACH } from "./tasks";

interface Words {
  ask: string;
  about: string;
  done: string;
  point: string;
  right: string;
  hints: readonly string[];
  wrong: Record<Slip, string>;
  notIt: string;
}
interface Props {
  start: Start;
  seed: number;
  goal: Goal;
  words: Words;
  onRight: () => void;
  outline?: (answer: number) => readonly number[];
  extra?: (c: Construction, answer: number, lens: Lens) => ReactNode;
  /** Shows once they've pointed to something, right or wrong. */
  compare?: (c: Construction, answer: number) => ReactNode;
  /** What comes after a right one. */
  children?: ReactNode;
}

/** Something to construct, in any way that works. The student says when it's done by pointing to it. */
export function Challenge({ start, seed, goal, words, onRight, outline, extra, compare, children }: Props) {
  const c = useConstruction(start);
  const size = useBoardSize(2);
  const [picking, setPicking] = useState(false);
  const [hints, setHints] = useState(0);
  /** What was pointed to, with how many steps there were. Changing the steps takes it back. */
  const [sent, setSent] = useState<{ id: number; steps: number } | null>(null);
  const answer = sent && sent.steps === c.steps.length && placeOf(c.figure, sent.id) ? sent.id : null;
  const right = answer !== null && alwaysHolds(c.start, c.steps, [answer], goal, seed);
  const slip = answer !== null && !right ? slipIn(c.start, c.steps, [answer], goal, seed) : null;
  useEffect(() => {
    if (right) onRight();
  }, [right, onRight]);

  const pick = (id: number) => {
    // Pointing at a crossing makes it a point, which is one more step.
    setSent({ id, steps: Math.max(c.steps.length, id - givenCount(c.start) + 1) });
    setPicking(false);
    c.setTool("move");
  };
  return (
    <Layout
      ask={words.ask}
      about={words.about}
      picture={
        <>
          <Toolbar construction={c} disabled={picking} />
          <ConstructionBoard
            construction={c}
            size={size}
            reach={REACH}
            label={S.board}
            outline={answer === null ? undefined : outline?.(answer)}
            extra={right && extra ? (lens) => extra(c, answer, lens) : undefined}
            onPick={picking ? pick : undefined}
          />
        </>
      }
    >
      {picking ? (
        <div className="ruler-next">
          <p role="status">{words.point}</p>
        </div>
      ) : (
        <NextMove construction={c} />
      )}
      {answer !== null && (
        <>
          {compare?.(c, answer)}
          <p role="status" className={`pz-said ${right ? "right-tone" : "wrong-tone"}`}>
            {right ? words.right : slip ? words.wrong[slip] : words.notIt}
          </p>
        </>
      )}
      {right ? (
        children
      ) : (
        <>
          <div className="nna-row">
            {picking ? (
              <button type="button" onClick={() => setPicking(false)}>
                {S.keep}
              </button>
            ) : (
              <button
                type="button"
                className="primary"
                disabled={!c.undo}
                onClick={() => {
                  setSent(null);
                  setPicking(true);
                }}
              >
                {words.done}
              </button>
            )}
            {!picking && hints < words.hints.length && (
              <button type="button" onClick={() => setHints(hints + 1)}>
                {hints === 0 ? S.hint : S.moreHint}
              </button>
            )}
          </div>
          <ol className="nna-hints" aria-live="polite">
            {words.hints.slice(0, hints).map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ol>
        </>
      )}
      <StepList construction={c} />
    </Layout>
  );
}
