import { MotionConfig } from "motion/react";
import { useCallback, useMemo, useState } from "react";
import { Stage, useStageFont, useStageSize } from "../../components/Stage";
import { defineVisualization } from "../../core/defineVisualization";
import type { PracticeProps } from "../../core/practice";
import type { VisualizationProps } from "../../core/types";
import { CirclePart } from "./Circle";
import { FormulaPart } from "./Formula";
import { LinesPart } from "./Lines";
import meta from "./meta";
import { OddsPart } from "./Odds";
import { ParallelPart } from "./Parallel";
import practice, { readProblem, writeProblem, type ProofProblem, type ProofResponse } from "./practice";
import { PracticeGame } from "./PracticeGame";
import { ReasonsPart } from "./Reasons";
import { SortPart } from "./Sort";
import { PARTS, S, type Part } from "./strings";
import { TrianglePart } from "./Triangle";
import "./styles.css";

const LEVELS = ["1", "2", "3", "4", "5"] as const;
const WAYS = ["build", "spot"] as const;

const params = {
  part: { type: "select", label: S.params.part, default: "circle", options: PARTS, optionLabels: S.params.parts },
  level: { type: "select", label: S.params.level, default: "1", options: LEVELS, optionLabels: S.levels },
  way: { type: "select", label: S.params.way, default: "build", options: WAYS, optionLabels: S.ways },
  problem: { type: "text", label: S.params.problem, default: "", hint: S.params.problemHint, teacherOnly: true },
} as const;

type Props = VisualizationProps<typeof params>;

function AreYouSure(props: Props) {
  return (
    <Stage>
      <MotionConfig reducedMotion="user">
        <Activity {...props} />
      </MotionConfig>
    </Stage>
  );
}

function Activity(props: Props) {
  const font = useStageFont(36, 15);
  return (
    <div className="ays-root" style={{ fontSize: font }}>
      {props.practice ? <PracticeGame practice={props.practice} /> : <Learn {...props} />}
    </div>
  );
}

function Learn(props: Props) {
  const { params: p, setParam, isLocked } = props;
  const problem = useMemo(() => readProblem(p.problem), [p.problem]);
  const locked = isLocked("problem");
  if (p.problem === "") return <Tour {...props} />;
  const more = !locked && (
    <div className="ays-more">
      <NewProblem {...props} />
      <button type="button" onClick={() => setParam("problem", "")}>
        {S.problem.backToTour}
      </button>
    </div>
  );
  if (!problem)
    return (
      <div className="ays-plain">
        <p>{locked ? S.problem.locked : S.problem.broken}</p>
        {more}
      </div>
    );
  return (
    <div className="ays-try">
      <Try key={p.problem} problem={problem} />
      {more}
    </div>
  );
}

/** A problem to try with nothing scored: the same page practice uses, checked here and not recorded. */
function Try({ problem }: { problem: ProofProblem }) {
  const [result, setResult] = useState<{ correct: boolean; mistake?: string } | null>(null);
  const [held, setHeld] = useState(false);
  const { height, tall } = useStageSize();
  const given: PracticeProps<ProofProblem, ProofResponse> = {
    problem,
    index: 0,
    count: 1,
    over: result?.correct ?? false,
    submit(response, options) {
      setHeld(options?.hold ?? false);
      setResult(practice.check(problem, response));
    },
    showResult: () => setHeld(false),
    useHint: () => {},
  };
  const nudge = result?.mistake && practice.mistakes[result.mistake]?.student;
  return (
    <>
      {/* The steps fill whatever they're in, so they need a height. On a laptop it leaves room for the result below. */}
      <div
        className="ays-try-body"
        style={
          "reasons" in problem ? { position: "relative", height: tall ? height : Math.max(380, height - 160) } : {}
        }
      >
        <PracticeGame practice={given} />
      </div>
      <div role="status" className="ays-verdict">
        {result && !held && (
          <p className={`pz-said ${result.correct ? "right-tone" : "wrong-tone"}`}>
            {result.correct ? S.problem.right : `${S.problem.wrong} ${nudge ?? ""}`}
          </p>
        )}
      </div>
    </>
  );
}

function Tour(props: Props) {
  const { params: p, setParam, isLocked } = props;
  const [done, setDone] = useState<Part | null>(null);
  const at = PARTS.indexOf(p.part);
  const finish = useCallback(() => setDone(p.part), [p.part]);
  const go = (to: number) => setParam("part", PARTS[to]);
  return (
    <div className="ays-tour">
      <div className="ays-part" key={p.part}>
        {p.part === "circle" && <CirclePart onDone={finish} />}
        {p.part === "formula" && <FormulaPart onDone={finish} />}
        {p.part === "sort" && <SortPart onDone={finish} />}
        {p.part === "odds" && <OddsPart onDone={finish} />}
        {p.part === "reasons" && <ReasonsPart onDone={finish} />}
        {p.part === "lines" && <LinesPart onDone={finish} />}
        {p.part === "parallel" && <ParallelPart onDone={finish} />}
        {p.part === "triangle" && <TrianglePart onDone={finish} />}
        {p.part === "names" && <Names {...props} />}
      </div>
      {!isLocked("part") && (
        <nav className="ays-nav" aria-label="Parts">
          <button type="button" disabled={at === 0} onClick={() => go(at - 1)}>
            {S.back}
          </button>
          <span className="dim">{S.part(at)}</span>
          {at < PARTS.length - 1 && (
            <button type="button" className={done === p.part ? "primary" : ""} onClick={() => go(at + 1)}>
              {done === p.part ? S.next : S.skip}
            </button>
          )}
        </nav>
      )}
    </div>
  );
}

/** The names come last, each with what the student already did. */
function Names(props: Props) {
  return (
    <div className="ays-names">
      <p className="ays-question">{S.names.ask}</p>
      <dl>
        {S.names.list.map(({ name, means, such }) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>
              {means}
              <ul>
                {such.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </dd>
          </div>
        ))}
      </dl>
      <p className="ays-lesson">{S.names.close}</p>
      {!props.isLocked("problem") && (
        <>
          <p>{S.names.try}</p>
          <NewProblem {...props} />
        </>
      )}
    </div>
  );
}

/** Makes a problem at the chosen level, with the same maker practice uses. */
function NewProblem({ params: p, setParam, isLocked }: Props) {
  const make = () => {
    const seed = Math.floor(Math.random() * 1e9);
    const [problem] = practice.generate({ seed, level: Number(p.level), mode: p.way, count: 1 });
    setParam("problem", writeProblem(problem));
  };
  return (
    <div className="ays-row">
      {!isLocked("level") && (
        <span className="ays-row" role="group" aria-label={S.problem.level}>
          {LEVELS.map((l) => (
            <button key={l} type="button" aria-pressed={l === p.level} onClick={() => setParam("level", l)}>
              {S.levels[l]}
            </button>
          ))}
        </span>
      )}
      {!isLocked("way") && (
        <span className="ays-row" role="group" aria-label={S.params.way}>
          {WAYS.map((w) => (
            <button key={w} type="button" aria-pressed={w === p.way} onClick={() => setParam("way", w)}>
              {S.ways[w]}
            </button>
          ))}
        </span>
      )}
      <button type="button" className="primary" onClick={make}>
        {S.problem.make}
      </button>
    </div>
  );
}

export default defineVisualization({ meta, params, Component: AreYouSure });
