import { useEffect, type ReactNode } from "react";
import type { Construction, Lens } from "../../components/constructions";
import { alwaysHolds, slipIn, type Goal, type Slip, type Start } from "../../core/constructions";
import { Hints, Workbench, type WorkbenchWords } from "./Workbench";

interface Words extends WorkbenchWords {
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

/** Something to construct on the Learn page, checked right away and not scored. */
export function Challenge({ start, seed, goal, words, onRight, outline, extra, compare, children }: Props) {
  const isRight = (c: Construction, answer: number) => alwaysHolds(c.start, c.steps, [answer], goal, seed);
  return (
    <Workbench
      start={start}
      words={words}
      isDone={(c, answer) => answer !== null && isRight(c, answer[0])}
      outline={([answer]) => outline?.(answer)}
      extra={extra && ((c, [answer], lens) => extra(c, answer, lens))}
      verdict={(c, [answer]) => {
        const right = isRight(c, answer);
        const slip = right ? null : slipIn(c.start, c.steps, [answer], goal, seed);
        return (
          <>
            {right && <Once then={onRight} />}
            {compare?.(c, answer)}
            <p role="status" className={`pz-said ${right ? "right-tone" : "wrong-tone"}`}>
              {right ? words.right : slip ? words.wrong[slip] : words.notIt}
            </p>
          </>
        );
      }}
      hints={<Hints hints={words.hints} />}
    >
      {children}
    </Workbench>
  );
}

function Once({ then }: { then: () => void }) {
  useEffect(then, [then]);
  return null;
}
