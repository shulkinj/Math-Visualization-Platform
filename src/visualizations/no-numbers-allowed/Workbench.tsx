import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import {
  ConstructionBoard,
  NextMove,
  StepList,
  Toolbar,
  useConstruction,
  type Construction,
  type Lens,
} from "../../components/constructions";
import { givenCount, isPoint, type Start } from "../../core/constructions";
import { Layout, useBoardSize } from "./Layout";
import { S } from "./strings";
import { REACH } from "./tasks";

export interface WorkbenchWords {
  ask: string;
  about: string;
  /** The button for saying it's finished. */
  done: string;
  /** What to do once it's pressed. */
  point: string;
}
interface Props {
  start: Start;
  words: WorkbenchWords;
  /** They've pointed to something. Called once each time, when everything it depends on is in the steps. */
  onAnswer?: (c: Construction, answer: number) => void;
  /** Whether it's finished, so there's nothing left to send. */
  isDone: (c: Construction, answer: number | null) => boolean;
  /** Shows while something is being pointed to, right or wrong. Changing the steps takes it away. */
  verdict?: (c: Construction, answer: number) => ReactNode;
  outline?: (answer: number) => readonly number[] | undefined;
  extra?: (c: Construction, answer: number, lens: Lens) => ReactNode;
  /** Beside the finished button, such as a way to get a hint. */
  hints?: ReactNode;
  /** What comes after it's done. */
  children?: ReactNode;
}

/** A board to construct something on, in any way that works. The student says it's finished by pointing to it. */
export function Workbench({ start, words, onAnswer, isDone, verdict, outline, extra, hints, children }: Props) {
  const c = useConstruction(start);
  const size = useBoardSize(2);
  const [picking, setPicking] = useState(false);
  /** What was pointed to, with how many steps there were. Changing the steps takes it back. */
  const [sent, setSent] = useState<{ id: number; steps: number } | null>(null);
  const answer = sent && sent.steps === c.steps.length && isPoint(c.start, c.steps, sent.id) ? sent.id : null;
  const done = isDone(c, answer);

  const told = useRef<object | null>(null);
  const tell = useEffectEvent((id: number) => onAnswer?.(c, id));
  useEffect(() => {
    if (answer === null || told.current === sent) return;
    told.current = sent;
    tell(answer);
  }, [answer, sent]);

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
            extra={done && answer !== null && extra ? (lens) => extra(c, answer, lens) : undefined}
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
      {answer !== null && verdict?.(c, answer)}
      {done ? (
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
            {hints}
          </div>
        </>
      )}
      <StepList construction={c} />
    </Layout>
  );
}

/** Hints that stay once they're shown, one more at a time. */
export function Hints({ hints, onTake }: { hints: readonly string[]; onTake?: () => void }) {
  const [taken, setTaken] = useState(0);
  return (
    <>
      {taken < hints.length && (
        <button
          type="button"
          onClick={() => {
            setTaken(taken + 1);
            onTake?.();
          }}
        >
          {taken === 0 ? S.hint : S.moreHint}
        </button>
      )}
      <ol className="nna-hints" aria-live="polite">
        {hints.slice(0, taken).map((h) => (
          <li key={h}>{h}</li>
        ))}
      </ol>
    </>
  );
}
