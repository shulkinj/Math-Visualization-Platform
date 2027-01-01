import { useMemo } from "react";
import { SpotSteps } from "../../components/practice";
import { Scene, type Lens, type Tool } from "../../components/constructions";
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
import { cornersIn, inOrder } from "./sayRound";
import { cornersOf, madeFor, toolsOf } from "./work";
import { P } from "./practiceStrings";
import { placeOf, REACH } from "./tasks";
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
  const count = cornersOf(problem.task);
  const tools: Tool[] = ["compass", "line", ...toolsOf(problem.task), "point", "move"];
  return (
    <Workbench
      start={start}
      count={count}
      tools={tools}
      words={{
        ...words,
        done: P.done,
        point: P.point,
        ...(count > 1 && { points: (chosen: readonly string[]) => P.points(count, chosen) }),
      }}
      isDone={() => over}
      onAnswer={(c, answer) => {
        if (over) return;
        practice.submit({ points: [...c.start.points], steps: [...c.steps], answer: [...answer] });
      }}
      outline={(answer, c) => {
        if (!over) return undefined;
        const ids = [...words.joins, ...answer];
        return count > 1
          ? inOrder(
              c.figure.map((_, id) => placeOf(c.figure, id)),
              ids,
            )
          : ids;
      }}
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
  const isShape = madeFor(problem.task, start, problem.steps).length > 1;
  return (
    <svg className="nna-picture" viewBox={`0 0 ${SIDE} ${SIDE}`} role="img" aria-label={P.picture}>
      <Scene
        lens={LENS}
        start={start}
        steps={steps}
        figure={draw(start, steps)}
        plain={!over}
        outline={isShape && shown >= problem.steps.length ? cornersIn(problem) : undefined}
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
  const task = P.reviews[problem.task];
  const wants: (...at: string[]) => string = task.wants;
  const made = madeFor(problem.task, start, problem.steps);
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
            <p className="nna-claim">{wants(...made.map((id) => P.letter(start, problem.steps, id)))}</p>
            <Picture problem={problem} shown={shown} picked={picked ?? (over ? step : null)} over={over} />
          </>
        )}
      />
    </div>
  );
}
