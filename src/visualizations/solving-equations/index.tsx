import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { Stage, useStageSize } from "../../components/Stage";
import { TexText } from "../../components/Tex";
import { smooth } from "../../core/animation";
import { defineVisualization } from "../../core/defineVisualization";
import type { VisualizationProps } from "../../core/types";
import { parseEquation, shortestPath, type Equation } from "../../core/algebra";
import { EquationView, MoveOptions, SolutionSummary, StepHistory, useEquationSolver } from "../../components/equation";
import { LEVELS } from "./levels";
import meta from "./meta";
import "./styles.css";

const params = {
  equation: {
    type: "text",
    label: "Equation",
    default: LEVELS[0].eq,
    hint: "Any linear equation in x, e.g. 3x + 5 = 2x - 7, 2(x + 3) = 14 or x/3 + 2 = 6.",
  },
  showWhy: { type: "boolean", label: "Explain why each move works", default: true },
  showPar: { type: "boolean", label: "Show the fewest possible moves", default: true },
  showStructure: { type: "boolean", label: "Underline each term (structure view)", default: false },
  freeMoves: { type: "boolean", label: "Allow any “both sides” move", default: true },
} as const;

type Props = VisualizationProps<typeof params>;

const FRAME_MS = 800;
/** Wait this long after the last keystroke before searching for the fewest moves. */
const PAR_DELAY_MS = 350;
/** Give up on the fewest-moves search after this long, so the page never freezes. */
const PAR_BUDGET_MS = 120;

function SolvingEquations(props: Props) {
  const parsed = useMemo(() => parseEquation(props.params.equation), [props.params.equation]);
  return (
    <Stage>
      <MotionConfig reducedMotion="user">
        {parsed.ok ? (
          // Keyed by the equation, so changing it starts a fresh puzzle.
          <Puzzle key={props.params.equation} start={parsed.eq} {...props} />
        ) : (
          <Shell {...props}>
            <div className="eqv-main">
              <p className="eqv-error">Can't read that equation yet: {parsed.error}</p>
            </div>
          </Shell>
        )}
      </MotionConfig>
    </Stage>
  );
}

/** Root layout and level picker, shared by the puzzle and the error screen. */
function Shell({
  params: p,
  setParam,
  isLocked,
  children,
  right,
}: Props & { children: React.ReactNode; right?: React.ReactNode }) {
  const { height } = useStageSize();
  return (
    <div className="eqv-root" style={{ fontSize: Math.max(11, height / 31) }}>
      <div className="eqv-top">
        {!isLocked("equation") && (
          <div className="eqv-levels" role="group" aria-label="Puzzles">
            {LEVELS.map((l, i) => (
              <button
                key={l.eq}
                className={`eqv-level${p.equation === l.eq ? " active" : ""}`}
                title={`${l.eq}: ${l.note}`}
                onClick={() => setParam("equation", l.eq)}
              >
                {i + 1}
              </button>
            ))}
          </div>
        )}
        <span className="eqv-spacer" />
        {right}
      </div>
      {children}
    </div>
  );
}

function Puzzle(props: Props & { start: Equation }) {
  const { start, params: p, setParam, isLocked } = props;
  const { height } = useStageSize();
  const solver = useEquationSolver(start, { frameMs: FRAME_MS });
  const { history, moves, animating, done, caption } = solver;
  // The search can take a while, so it runs only once typing pauses, and has a time limit.
  // Running it on every keystroke froze the page long enough for keys to repeat on their own.
  const [par, setPar] = useState<number | null>(null);
  useEffect(() => {
    const t = window.setTimeout(() => setPar(shortestPath(start, 9, 20000, PAR_BUDGET_MS)), PAR_DELAY_MS);
    return () => window.clearTimeout(t);
  }, [start]);

  const levelIndex = LEVELS.findIndex((l) => l.eq === p.equation);
  const next = levelIndex >= 0 && levelIndex < LEVELS.length - 1 ? LEVELS[levelIndex + 1] : null;

  const right = (
    <div className="eqv-score">
      <span>
        Moves <b>{moves}</b>
      </span>
      {p.showPar && par !== null && (
        <span title="The fewest moves that can finish this puzzle">
          Fewest possible <b>{par}</b>
        </span>
      )}
      <button disabled={moves === 0 && !animating} onClick={solver.undo}>
        Undo
      </button>
      <button disabled={moves === 0 && !animating} onClick={solver.restart}>
        Restart
      </button>
    </div>
  );

  let parMsg: string | null = null;
  if (p.showPar && par !== null) {
    parMsg =
      moves <= par
        ? `★ ${moves} moves: that's the fewest possible. Is there a different path that's just as short?`
        : `You used ${moves} moves. There's a path with only ${par}. Can you find it?`;
  }

  return (
    <Shell {...props} right={right}>
      <div className="eqv-main">
        <EquationView
          frame={solver.frame}
          selected={solver.selected?.id ?? null}
          interactive={!animating && !done}
          structure={p.showStructure}
          status={solver.viewStatus}
          baseFont={height / 8.5}
          onPick={solver.pick}
        />
        <div className="eqv-caption" aria-live="polite">
          <AnimatePresence mode="wait">
            <motion.div
              key={caption ? caption.label + history.length : "intro"}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3, ease: smooth }}
            >
              {caption ? (
                <>
                  <TexText>{caption.label}</TexText>
                  {p.showWhy && caption.why && <TexText className="eqv-why">{caption.why}</TexText>}
                </>
              ) : (
                <TexText className="eqv-why">
                  {`Goal: get $x$ by itself on one side. Click any term to see what you can do with it.${levelIndex >= 0 ? ` (${LEVELS[levelIndex].note})` : ""}`}
                </TexText>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <div className="eqv-bottom">
        {done && !animating ? (
          <SolutionSummary
            status={solver.status}
            start={start}
            aside={parMsg && <span className="eqv-par">{parMsg}</span>}
          >
            <div className="row">
              <button onClick={solver.restart}>Try another path</button>
              {next && !isLocked("equation") && (
                <button className="primary" onClick={() => setParam("equation", next.eq)}>
                  Next puzzle →
                </button>
              )}
            </div>
          </SolutionSummary>
        ) : (
          <MoveOptions
            eq={solver.current.eq}
            options={solver.options}
            selectedItem={solver.selectedItem}
            hint={solver.hint}
            busy={animating}
            freeMoves={p.freeMoves}
            onPlay={solver.play}
            onCancel={solver.clearSelection}
          />
        )}
      </div>

      <StepHistory history={history} activeIndex={moves} onPick={solver.goTo} disabled={animating} />
    </Shell>
  );
}

export default defineVisualization({ meta, params, Component: SolvingEquations });
