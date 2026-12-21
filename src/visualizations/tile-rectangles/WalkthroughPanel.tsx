import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { TexText } from "../../components/Tex";
import { smooth } from "../../core/animation";
import type { WalkStep } from "./walkthrough";

/**
 * Questions to think through after a level, one at a time. A wrong answer gets
 * a nudge and another try; the right one explains why and lights up the tiles
 * it's about (through onHighlight).
 */
export function Walkthrough({
  steps,
  onHighlight,
  onFinish,
}: {
  steps: WalkStep[];
  onHighlight: (kinds: string[] | undefined) => void;
  onFinish?: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [tried, setTried] = useState<number[]>([]);
  const [done, setDone] = useState(false);
  const step = steps[index];
  const solved = step ? tried.some((i) => step.options[i].correct) : false;
  const last = tried.at(-1);

  if (done || !step)
    return (
      <div className="tr-walk">
        <p className="tr-walk-done">Nice thinking. You've worked through all of it.</p>
        {onFinish && (
          <button className="primary" onClick={onFinish}>
            Next level →
          </button>
        )}
      </div>
    );

  const pick = (i: number) => {
    if (solved || tried.includes(i)) return;
    setTried((t) => [...t, i]);
    if (step.options[i].correct) onHighlight(step.highlight);
  };
  const next = () => {
    onHighlight(undefined);
    setTried([]);
    if (index + 1 < steps.length) setIndex(index + 1);
    else setDone(true);
  };

  return (
    <div className="tr-walk" aria-live="polite">
      <div className="tr-walk-head">
        <span>Think it through</span>
        <span className="tr-walk-count">
          {index + 1} / {steps.length}
        </span>
      </div>
      <AnimatePresence mode="wait">
        <motion.div
          key={index}
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -12 }}
          transition={{ duration: 0.25, ease: smooth }}
        >
          <p className="tr-walk-prompt">
            <TexText>{step.prompt}</TexText>
          </p>
          <div className="tr-walk-options" role="group" aria-label="Answers">
            {step.options.map((o, i) => {
              const state = tried.includes(i) ? (o.correct ? "right" : "wrong") : "";
              return (
                <button
                  key={o.label}
                  className={`tr-walk-option ${state}`}
                  disabled={solved || tried.includes(i)}
                  aria-pressed={tried.includes(i)}
                  onClick={() => pick(i)}
                >
                  <TexText>{o.label}</TexText>
                </button>
              );
            })}
          </div>
          {last !== undefined && (
            <p className={`tr-walk-feedback ${step.options[last].correct ? "right" : "wrong"}`}>
              <TexText>{step.options[last].feedback}</TexText>
            </p>
          )}
          {solved && (
            <>
              <p className="tr-walk-explain">
                <TexText>{step.explain}</TexText>
              </p>
              <button className="primary" onClick={next}>
                {index + 1 < steps.length ? "Next question →" : "Finish"}
              </button>
            </>
          )}
        </motion.div>
      </AnimatePresence>
      {!solved && (
        <button className="tr-walk-skip" onClick={() => setDone(true)}>
          Skip the questions
        </button>
      )}
    </div>
  );
}
