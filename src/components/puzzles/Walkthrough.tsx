import { MotionConfig } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { WalkStep } from "../../core/puzzles";
import { MarkedButton } from "../practice";
import { TexText } from "../Tex";
import "./puzzles.css";

export interface WalkthroughProps {
  steps: readonly WalkStep[];
  /** This question has just been answered, so the puzzle can light up what it's about. Null when moving on. */
  onSolved?: (step: number | null) => void;
  /** Something to show with the reason, once a question is answered. */
  picture?: (step: number) => ReactNode;
  /** What comes after the last question, such as a "New puzzle" button. */
  children?: ReactNode;
}

/**
 * Questions about a puzzle, one at a time, and nothing is scored. A wrong answer gets a nudge and another try. The
 * right one says why. Give it a new key for each puzzle.
 */
export function Walkthrough({ steps, onSolved, picture, children }: WalkthroughProps) {
  const [index, setIndex] = useState(0);
  const [tried, setTried] = useState<number[]>([]);
  const [skipped, setSkipped] = useState(false);
  const heading = useRef<HTMLParagraphElement>(null);
  const moved = useRef(false);

  // The button that was pressed is gone, so take the keyboard and screen reader to what replaced it.
  useEffect(() => {
    if (moved.current) heading.current?.focus();
  }, [index, skipped]);

  if (skipped || index >= steps.length)
    return (
      <div className="pz-walk">
        <p ref={heading} tabIndex={-1} className={skipped ? "" : "pz-said right-tone"}>
          {skipped ? "Questions skipped." : "You've worked through every question."}
        </p>
        {children}
      </div>
    );

  const { prompt, options, why } = steps[index];
  const last = tried.at(-1);
  const solved = last !== undefined && options[last].correct;
  const pick = (i: number) => {
    if (solved || tried.includes(i)) return;
    setTried([...tried, i]);
    if (options[i].correct) onSolved?.(index);
  };
  const leave = (go: () => void) => {
    moved.current = true;
    onSolved?.(null);
    setTried([]);
    go();
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="pz-walk practice">
        <p className="pz-count">
          Question {index + 1} of {steps.length}
        </p>
        <p ref={heading} tabIndex={-1} className="pz-prompt">
          <TexText>{prompt}</TexText>
        </p>
        <div className="pz-options" role="group" aria-label="Answers">
          {options.map((o, i) => (
            <MarkedButton
              key={`${index}-${i}`}
              mark={!tried.includes(i) ? null : o.correct ? "right" : "wrong"}
              moving={i === last}
              aria-pressed={tried.includes(i)}
              aria-disabled={solved || tried.includes(i)}
              onClick={() => pick(i)}
            >
              <TexText>{o.label}</TexText>
            </MarkedButton>
          ))}
        </div>
        <div role="status">
          {last !== undefined && (
            <p className={`pz-said ${solved ? "right-tone" : "wrong-tone"}`}>
              <TexText>{options[last].feedback}</TexText>
            </p>
          )}
          {solved && (
            <p className="pz-why">
              <TexText>{why}</TexText>
            </p>
          )}
          {solved && picture?.(index)}
        </div>
        {solved ? (
          <button type="button" className="primary" onClick={() => leave(() => setIndex(index + 1))}>
            {index + 1 < steps.length ? "Next question" : "Finish"}
          </button>
        ) : (
          <button type="button" className="pz-skip" onClick={() => leave(() => setSkipped(true))}>
            Skip the questions
          </button>
        )}
      </div>
    </MotionConfig>
  );
}
