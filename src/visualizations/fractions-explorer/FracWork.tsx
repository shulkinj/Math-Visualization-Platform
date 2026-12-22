import { AnimatePresence, motion } from "motion/react";
import { Tex } from "../../components/Tex";
import { smooth } from "../../core/animation";
import { fracTex, OP_TEX, type Frac, type FState, type Problem, type Which } from "./logic";
import "./work.css";

export interface Work {
  kind: "split" | "group";
  which: Which;
  k: number;
}

/**
 * When each phase of the working starts, in ms. Phase 0 is the fraction as it was.
 * Split: 1 = "× k" slides in on top and bottom, 2 = multiplied out.
 * Group: 1 = rewritten with the common factor, 2 = the factor is crossed out, 3 = it's gone.
 * The bars change at the last phase, together with the numbers.
 */
export const WORK_PHASES: Record<Work["kind"], number[]> = {
  split: [350, 1650],
  group: [350, 1650, 2650],
};

/** The top or the bottom of the fraction being worked on. */
function Line({ before, work, phase }: { before: number; work: Work; phase: number }) {
  const { kind, k } = work;
  const base = kind === "split" ? (phase < 2 ? before : before * k) : phase < 1 ? before : before / k;
  const showFactor = phase === 1 || (kind === "group" && phase === 2);
  return (
    <span className="fx-work-line">
      <motion.span
        key={base}
        initial={phase === 0 ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.45, ease: smooth }}
      >
        {base}
      </motion.span>
      <AnimatePresence>
        {showFactor && (
          <motion.span
            key="factor"
            className="fx-work-factor"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: "auto", opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.5, ease: smooth }}
          >
            <span className="fx-work-times">×</span>
            <span className="fx-work-k">
              {k}
              {kind === "group" && phase >= 2 && (
                <motion.span
                  className="fx-work-strike"
                  initial={{ scaleX: 0, rotate: -35 }}
                  animate={{ scaleX: 1, rotate: -35 }}
                  transition={{ duration: 0.4, ease: smooth }}
                />
              )}
            </span>
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}

/** The expression while one fraction is being split or grouped, showing the working on its top and bottom. */
export function WorkingExpression({
  problem: p,
  before,
  work,
  phase,
  colors,
}: {
  problem: Problem;
  /** The state before the move. */
  before: FState;
  work: Work;
  phase: number;
  colors: Record<Which, string>;
}) {
  const show = (which: Which, f: Frac) =>
    which === work.which ? (
      <span className="fx-work-frac" style={{ color: colors[which] }}>
        <Line before={f.n} work={work} phase={phase} />
        <span className="fx-work-bar" />
        <Line before={f.d} work={work} phase={phase} />
      </span>
    ) : (
      <Tex>{fracTex(f, colors[which])}</Tex>
    );
  return (
    <span className="fx-work">
      {show("a", before.a)}
      {before.b && (
        <>
          <Tex>{OP_TEX[p.op]}</Tex>
          {show("b", before.b)}
        </>
      )}
      {before.result && (
        <>
          <Tex>=</Tex>
          {show("r", before.result)}
        </>
      )}
    </span>
  );
}
