import { useMemo } from "react";
import { SpotSteps } from "../../components/practice";
import { Scene, type Lens } from "../../components/constructions";
import { draw, givenCount, type Slip } from "../../core/constructions";
import type { PracticeProps } from "../../core/practice";
import { FLAWS, NOT_THIS } from "./flaws";
import {
  flawIn,
  startFor,
  type BuildProblem,
  type ReviewProblem,
  type RulerProblem,
  type RulerResponse,
} from "./practice";
import { explain, stepSays } from "./say";
import { madeFor } from "./same";
import { P } from "./practiceStrings";
import { REACH } from "./tasks";
import { Hints, Workbench } from "./Workbench";

type Practice<Q extends RulerProblem = RulerProblem> = PracticeProps<Q, RulerResponse>;
const READ_MS = 3600;

/** One problem from a practice set. */
export function PracticeGame({ practice }: { practice: Practice }) {
  return practice.problem.kind === "review" ? (
    <Review practice={practice as Practice<ReviewProblem>} />
  ) : (
    <Build practice={practice as Practice<BuildProblem>} />
  );
}

function Build({ practice }: { practice: Practice<BuildProblem> }) {
  const { problem, over } = practice;
  const start = useMemo(() => startFor(problem), [problem]);
  const words = P.tasks[problem.task];
  return (
    <Workbench
      start={start}
      words={{ ...words, done: P.done, point: P.point }}
      isDone={() => over}
      onAnswer={(c, answer) => {
        if (over) return;
        practice.submit({ points: [...c.start.points], steps: [...c.steps], answer: [answer] });
      }}
      outline={(answer) => (over ? [...words.joins, answer] : undefined)}
      hints={<Hints hints={words.hints} onTake={practice.useHint} />}
    >
      <p className="pz-said right-tone" role="status">
        {words.why}
      </p>
      <p className="dim">{P.drag}</p>
    </Workbench>
  );
}

const SIDE = 400;
const LENS: Lens = { width: SIDE, height: SIDE, unit: SIDE / (2 * REACH), middle: [0, 0] };

/** A classmate's figure, as far as it's been drawn. */
function Picture({
  problem,
  shown,
  picked,
  over,
}: {
  problem: ReviewProblem;
  shown: number;
  picked: number | null;
  over: boolean;
}) {
  const start = startFor(problem);
  const steps = problem.steps.slice(0, shown);
  return (
    <svg className="nna-picture" viewBox={`0 0 ${SIDE} ${SIDE}`} role="img" aria-label={P.picture}>
      <Scene
        lens={LENS}
        start={start}
        steps={steps}
        figure={draw(start, steps)}
        plain={!over}
        lit={picked === null || picked >= shown ? null : givenCount(start) + picked}
      />
    </svg>
  );
}

function Review({ practice }: { practice: Practice<ReviewProblem> }) {
  const { problem, over } = practice;
  const start = useMemo(() => startFor(problem), [problem]);
  const { step, slip } = useMemo(() => flawIn(problem), [problem]);
  const { why, fix } = useMemo(() => explain(problem), [problem]);
  const says = useMemo(() => stepSays(problem), [problem]);
  const task = P.reviews[problem.task as keyof typeof P.reviews];
  const made = madeFor(start, problem.steps);
  return (
    <div className="pz-spot spot-beside nna-spot">
      <SpotSteps
        over={over}
        start={task.given}
        steps={says.map((said) => ({ said, result: null }))}
        wrongStep={step}
        reason={slip}
        reasons={problem.reasons.map((key) => ({ key, ...FLAWS[key] }))}
        notThis={(key) => NOT_THIS[key as Slip]}
        explain={
          <>
            <p>{why}</p>
            <p>{fix}</p>
          </>
        }
        keepScene
        stepMs={READ_MS}
        onAnswer={(at, key, right) => practice.submit({ spotted: { step: at, reason: key as Slip } }, { hold: right })}
        onCheered={practice.showResult}
        scene={(shown, picked) => (
          <>
            <p className="nna-claim">{task.wants(P.letter(start, problem.steps, made))}</p>
            <Picture problem={problem} shown={shown} picked={picked ?? (over ? step : null)} over={over} />
          </>
        )}
      />
    </div>
  );
}
