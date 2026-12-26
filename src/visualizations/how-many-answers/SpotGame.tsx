import { useMemo } from "react";
import { SpotSteps } from "../../components/practice";
import type { PracticeProps } from "../../core/practice";
import { mistakeIn, REASONS, stepsOf, type OrderProblem, type OrderResponse, type Reason } from "./practice";

/** Someone worked it out, and used one sign too early. Which step, and what went wrong? */
export function SpotGame({ practice }: { practice: PracticeProps<OrderProblem, OrderResponse> }) {
  const { problem, over } = practice;
  const { text, taps, reasons } = problem;
  const steps = useMemo(() => stepsOf(text, taps!), [text, taps]);
  const { step, reason } = useMemo(() => mistakeIn(problem), [problem]);
  return (
    <SpotSteps
      over={over}
      start={text}
      steps={steps.map((s) => ({ said: s.said, result: s.leaves }))}
      wrongStep={step}
      reason={reason}
      reasons={reasons!.map((key) => ({ key, name: REASONS[key] }))}
      onAnswer={(at, why, right) => practice.submit({ spotted: { step: at, reason: why as Reason } }, { hold: right })}
      onCheered={practice.showResult}
      scene={(shown) => <p className="hma-spot-line">{shown === 0 ? text : steps[shown - 1].leaves}</p>}
    />
  );
}
