import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import {
  ConstructionBoard,
  NextMove,
  StepList,
  Toolbar,
  useConstruction,
  type Construction,
  type Lens,
  type Tool,
} from "../../components/constructions";
import { givenCount, isPoint, letterOf, type Start } from "../../core/constructions";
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
  /** What to do when there are several to point to, with the letters of those chosen so far. */
  points?: (chosen: readonly string[]) => string;
}
interface Props {
  start: Start;
  words: WorkbenchWords;
  /** How many points to point to. */
  count?: number;
  /** Left out, the basic ones. */
  tools?: readonly Tool[];
  /** They've pointed to something. Called once each time, when everything it depends on is in the steps. */
  onAnswer?: (c: Construction, answer: readonly number[]) => void;
  /** Whether it's finished, so there's nothing left to send. */
  isDone: (c: Construction, answer: readonly number[] | null) => boolean;
  /** Shows while something is being pointed to, right or wrong. Changing the steps takes it away. */
  verdict?: (c: Construction, answer: readonly number[]) => ReactNode;
  outline?: (answer: readonly number[], c: Construction) => readonly number[] | undefined;
  extra?: (c: Construction, answer: readonly number[], lens: Lens) => ReactNode;
  /** Beside the finished button, such as a way to get a hint. */
  hints?: ReactNode;
  /** What comes after it's done. */
  children?: ReactNode;
}

/** A board to construct something on, in any way that works. The student says it's finished by pointing to it. */
export function Workbench({
  start,
  words,
  count = 1,
  tools,
  onAnswer,
  isDone,
  verdict,
  outline,
  extra,
  hints,
  children,
}: Props) {
  const c = useConstruction(start);
  const size = useBoardSize(2);
  /** The points chosen so far, while they're being pointed to. */
  const [picking, setPicking] = useState<readonly number[] | null>(null);
  /** What was pointed to, with how many steps there were. Changing the steps takes it back. */
  const [sent, setSent] = useState<{ ids: readonly number[]; steps: number } | null>(null);
  const answer =
    sent && sent.steps === c.steps.length && sent.ids.every((id) => isPoint(c.start, c.steps, id)) ? sent.ids : null;
  const done = isDone(c, answer);

  const told = useRef<object | null>(null);
  const tell = useEffectEvent((ids: readonly number[]) => onAnswer?.(c, ids));
  useEffect(() => {
    if (answer === null || told.current === sent) return;
    told.current = sent;
    tell(answer);
  }, [answer, sent]);

  const pick = (id: number) => {
    const was = picking ?? [];
    const ids = was.includes(id) ? was.filter((n) => n !== id) : [...was, id];
    if (ids.length < count) return setPicking(ids);
    // Pointing at a crossing makes it a point, which is one more step.
    setSent({ ids, steps: Math.max(c.steps.length, id - givenCount(c.start) + 1) });
    setPicking(null);
    c.setTool("move");
  };
  return (
    <Layout
      ask={words.ask}
      about={words.about}
      picture={
        <>
          <Toolbar construction={c} disabled={picking !== null} tools={tools} />
          <ConstructionBoard
            construction={c}
            size={size}
            reach={REACH}
            label={S.board}
            outline={answer === null ? undefined : outline?.(answer, c)}
            extra={done && answer !== null && extra ? (lens) => extra(c, answer, lens) : undefined}
            onPick={picking ? pick : undefined}
            picked={picking ?? undefined}
          />
        </>
      }
    >
      {picking ? (
        <div className="ruler-next">
          <p role="status">{words.points?.(picking.map((id) => letterOf(c.start, c.steps, id))) ?? words.point}</p>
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
              <button type="button" onClick={() => setPicking(null)}>
                {S.keep}
              </button>
            ) : (
              <button
                type="button"
                className="primary"
                disabled={!c.undo}
                onClick={() => {
                  setSent(null);
                  setPicking([]);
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
