import type { ReactNode } from "react";
import { ScalarLine, SPAN, useAnimatedK, type ScalarLineProps } from "../../components/numberline";
import { useStageSize } from "../../components/Stage";
import { WhyButton } from "../../components/why";
import { transform, type Op } from "../../core/numberline";
import { S } from "./strings";

/** Settings every activity needs. */
export interface Common {
  seed: number;
  money: boolean;
  showWhy: boolean;
}

/** Explanation of a move, in dollars when money is showing. Null when explanations are off. */
export const whyText = ({ money, showWhy }: Common, op: Op, k: number) =>
  showWhy ? (money ? S.money.why(op, k) : S.why(op, k)) : null;

/** The number line as a strip across the stage. */
export function Line(props: ScalarLineProps) {
  const { height } = useStageSize();
  return (
    <div className="fq-line">
      <ScalarLine height={Math.max(140, Math.round(height * 0.32))} biggerLabel={S.bigger} names={S.names} {...props} />
    </div>
  );
}

/** Lets a scene animate k on its own; give it a new key and `fromRest` to replay from the start. */
export function Moving({
  target,
  op,
  fromRest,
  children,
}: {
  target: number;
  op: Op;
  fromRest?: boolean;
  children: (shownK: number, moving: boolean) => ReactNode;
}) {
  const [shownK, moving] = useAnimatedK(target, op, fromRest);
  return children(shownK, moving);
}

export type Tone = "plain" | "good" | "bad";

/** What just happened. Always on the page, so screen readers announce every change. */
export function Status({ tone = "plain", children }: { tone?: Tone; children?: ReactNode }) {
  return (
    <div className={`fq-status ${tone}`} role="status" aria-live="polite" aria-atomic="true">
      {children}
    </div>
  );
}

export const offEdge = (op: Op, k: number, ...xs: number[]) =>
  xs.some((x) => Math.abs(transform(op, k, x) ?? 0) > SPAN);

/** A labelled − value + control, for picking a whole number. */
export function Stepper({
  label,
  value,
  min,
  max,
  onChange,
  disabled,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  disabled?: boolean;
}) {
  return (
    <span className="fq-stepper" role="group" aria-label={label}>
      <span>{label}</span>
      <WhyButton
        disabled={disabled}
        why={value <= min && S.range(min, max)}
        onClick={() => onChange(value - 1)}
        aria-label={`${label}: ${S.less}`}
      >
        −
      </WhyButton>
      <output>{String(value).replace("-", "−")}</output>
      <WhyButton
        disabled={disabled}
        why={value >= max && S.range(min, max)}
        onClick={() => onChange(value + 1)}
        aria-label={`${label}: ${S.more}`}
      >
        +
      </WhyButton>
    </span>
  );
}
