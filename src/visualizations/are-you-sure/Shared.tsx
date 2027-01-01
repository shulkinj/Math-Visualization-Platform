import { useMemo, useState, type ReactNode } from "react";
import { SpotSteps } from "../../components/practice";
import { HintButton } from "../../components/puzzles";
import { ALREADY_SENT, WhyButton } from "../../components/why";
import type { PracticeProps } from "../../core/practice";
import { explain } from "./explain";
import { aboutFlaw, FLAWS, NOT_THIS, type FlawKind } from "./flaws";
import {
  flawIn,
  type ArgueProblem,
  type CritiqueProblem,
  type ProofProblem,
  type ProofResponse,
  type ReviewProblem,
} from "./practice";
import { S } from "./strings";

export type Practice<P extends ProofProblem = ProofProblem> = PracticeProps<P, ProofResponse>;

/** Long steps need longer to read than the usual ones. */
const READ_MS = 4200;

/** Keeps the button from sending the same answer twice, and offers hints one at a time. */
export function Send({
  practice,
  ready,
  sent,
  label,
  hints,
  onSend,
}: {
  practice: Practice;
  /** Every part of the answer is there. */
  ready: boolean;
  /** It was sent, and nothing has changed since. */
  sent: boolean;
  label: string;
  hints: readonly string[];
  onSend: () => void;
}) {
  const [taken, setTaken] = useState<readonly string[]>([]);
  const hint = hints.find((h) => !taken.includes(h)) ?? null;
  if (practice.over) return null;
  return (
    <div className="ays-row">
      <WhyButton className="primary" why={!ready ? S.notReady : sent && ALREADY_SENT} onClick={onSend}>
        {label}
      </WhyButton>
      <HintButton
        hint={hint}
        onTake={() => {
          setTaken([...taken, hint!]);
          practice.useHint();
        }}
      />
    </div>
  );
}

/** Spot the mistake, with what the classmate is arguing about above it. */
export function Spot<P extends ArgueProblem | CritiqueProblem | ReviewProblem>({
  practice,
  heading,
  says,
  scene,
  start,
}: {
  practice: Practice<P>;
  heading: string;
  says: readonly ReactNode[];
  scene: (shown: number, picked: number | null) => ReactNode;
  start: string;
}) {
  const { problem, over } = practice;
  const { step, reason } = useMemo(() => flawIn(problem), [problem]);
  const { why, fix } = useMemo(() => explain(problem), [problem]);
  return (
    <div className="pz-spot spot-beside">
      <SpotSteps
        over={over}
        start={start}
        steps={says.map((said) => ({ said, result: null }))}
        wrongStep={step}
        reason={reason}
        reasons={problem.reasons.map((key) => ({
          key,
          name: FLAWS[key].name,
          about: aboutFlaw(key, problem.kind === "review"),
        }))}
        notThis={(key) => NOT_THIS[key as FlawKind]}
        explain={
          <>
            <p>{why}</p>
            <p>{fix}</p>
          </>
        }
        keepScene
        stepMs={READ_MS}
        onAnswer={(at, why, right) =>
          practice.submit({ spotted: { step: at, reason: why as keyof typeof FLAWS } }, { hold: right })
        }
        onCheered={practice.showResult}
        scene={(shown, picked) => (
          <>
            <p className="dim">{heading}</p>
            {scene(shown, picked)}
          </>
        )}
      />
    </div>
  );
}
