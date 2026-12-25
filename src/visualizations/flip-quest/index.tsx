import { useState } from "react";
import { Stage, useStageSize } from "../../components/Stage";
import { defineVisualization } from "../../core/defineVisualization";
import { RAY_PROBLEMS, type ClaimId } from "../../core/numberline";
import type { VisualizationProps } from "../../core/types";
import { ClaimsGame } from "./ClaimsGame";
import meta from "./meta";
import { MysteryGame } from "./MysteryGame";
import { PracticeGame, PuzzleGame, StreakGame } from "./PredictGame";
import { Quest } from "./Quest";
import { RayGame } from "./RayGame";
import { S } from "./strings";
import "./styles.css";
import type { Common } from "./ui";

const MODES = ["quest", "predict", "claims", "mystery", "ray", "puzzle"] as const;
const OPS = ["multiply", "divide", "add"] as const;
const CLAIM_ORDER: ClaimId[] = ["multiply-zero", "multiply-bigger", "add-negative", "divide-never"];

const params = {
  mode: { type: "select", label: S.params.mode, default: "quest", options: MODES, optionLabels: S.params.modes },
  level: { type: "number", label: S.params.level, default: 1, min: 1, max: 5, step: 1 },
  seed: { type: "number", label: S.params.seed, default: 7, min: 0, max: 9999, step: 1, hint: S.params.seedHint },
  freeNav: { type: "boolean", label: S.params.freeNav, default: false },
  moneyView: { type: "boolean", label: S.params.moneyView, default: false },
  showWhy: { type: "boolean", label: S.params.showWhy, default: false },
  predictGoal: { type: "number", label: S.params.predictGoal, default: 5, min: 3, max: 10, step: 1 },
  a: { type: "number", label: S.params.a, default: -2, min: -4, max: 4, step: 0.5 },
  b: { type: "number", label: S.params.b, default: 3, min: -4, max: 4, step: 0.5 },
  k: { type: "number", label: S.params.k, default: -2, min: -3, max: 3, step: 0.1 },
  op: {
    type: "select",
    label: S.params.op,
    default: "multiply",
    options: OPS,
    optionLabels: S.ops,
    hint: S.params.opHint,
  },
} as const;

type Props = VisualizationProps<typeof params>;

const snap = (v: number) => Math.min(4, Math.max(-4, Math.round(v * 2) / 2));

function FlipQuest(props: Props) {
  return (
    <Stage>
      <Activity {...props} />
    </Stage>
  );
}

function Activity({ params: p, setParam, isLocked, mode: view, practice }: Props) {
  const { height } = useStageSize();
  const teacher = view === "teacher";
  // Shared links can hold values between the steps, so round them.
  const seed = Math.round(p.seed);
  const goal = Math.round(p.predictGoal);
  const common: Common = { seed, money: p.moneyView, showWhy: p.showWhy };

  const scene = () => {
    if (practice) return <PracticeGame practice={practice} common={common} />;
    switch (p.mode) {
      case "predict":
        return <StreakGame key={seed} kind="mixed" goal={goal} common={common} />;
      case "claims":
        return <ClaimsGame ids={CLAIM_ORDER} common={common} />;
      case "mystery":
        return <MysteryGame key={seed} seed={seed} />;
      case "ray":
        return <RayProblems common={common} />;
      case "puzzle":
        return (
          <PuzzleGame
            setting={{ a: p.a, b: p.b, op: p.op, k: p.k }}
            common={common}
            teacher={teacher}
            onMoveA={isLocked("a") ? undefined : (x) => setParam("a", snap(x))}
            onMoveB={isLocked("b") ? undefined : (x) => setParam("b", snap(x))}
          />
        );
      default:
        return (
          <Quest
            level={Math.round(p.level)}
            setLevelParam={(l) => setParam("level", l)}
            levelLocked={isLocked("level")}
            freeNav={p.freeNav}
            goal={goal}
            common={common}
            teacher={teacher}
          />
        );
    }
  };
  return (
    <div className="fq-root" style={{ fontSize: Math.max(13, height / 33) }}>
      {scene()}
    </div>
  );
}

/** The built-in inequalities, any of them, in any order. */
function RayProblems({ common }: { common: Common }) {
  const [index, setIndex] = useState(0);
  const last = index === RAY_PROBLEMS.length - 1;
  return (
    <>
      <div className="fq-top">
        <div className="fq-pills" role="group" aria-label={S.params.modes.ray}>
          {RAY_PROBLEMS.map((p, i) => (
            <button
              key={p.id}
              className={i === index ? "active" : ""}
              aria-current={i === index ? "step" : undefined}
              aria-label={S.ray.problem(i + 1)}
              onClick={() => setIndex(i)}
            >
              {i + 1}
            </button>
          ))}
        </div>
      </div>
      <RayGame
        key={index}
        problem={RAY_PROBLEMS[index]}
        common={common}
        after={
          <button className="primary" autoFocus onClick={() => setIndex(last ? 0 : index + 1)}>
            {last ? S.ray.first : S.ray.next}
          </button>
        }
      />
    </>
  );
}

export default defineVisualization({ meta, params, Component: FlipQuest });
