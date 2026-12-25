import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Stage, useStageSize } from "../../components/Stage";
import { TexText } from "../../components/Tex";
import { smooth } from "../../core/animation";
import { defineVisualization } from "../../core/defineVisualization";
import type { PracticeProps } from "../../core/practice";
import type { VisualizationProps } from "../../core/types";
import { parseEquation, shortestPath, type Equation } from "../../core/algebra";
import { EquationView, MoveOptions, SolutionSummary, StepHistory, useEquationSolver } from "../../components/equation";
import { LEVELS } from "./levels";
import meta from "./meta";
import type { EquationProblem, EquationResponse } from "./practice";
import { MixedOptions, PathReview, Questions, SpotMistake } from "./PracticeModes";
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

/** A practice set chooses the equation, and its mode adds to what a guest sees. See PracticeModes.tsx. */
function SolvingEquations(props: Props) {
  const { practice } = props;
  if (!practice) return <Activity {...props} />;
  const { equation, mode } = practice.problem as EquationProblem;
  if (mode === "spot") return <SpotMistake practice={practice as PracticeProps<EquationProblem, EquationResponse>} />;
  return <Activity {...props} params={{ ...props.params, equation }} />;
}

function Activity(props: Props) {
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
  practice,
  children,
  right,
}: Props & { children: React.ReactNode; right?: React.ReactNode }) {
  const { height } = useStageSize();
  return (
    <div className={`eqv-root${practice ? " practice" : ""}`} style={{ fontSize: Math.max(11, height / 31) }}>
      <div className="eqv-top">
        {!isLocked("equation") && !practice && (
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
  const { start, params: p, setParam, isLocked, practice } = props;
  const { height } = useStageSize();
  const solver = useEquationSolver(start, { frameMs: FRAME_MS });
  const { history, moves, animating, done, caption } = solver;
  const problem = practice ? (practice.problem as EquationProblem) : null;
  const mixed = problem?.mode === "avoid" || problem?.mode === "shortest";
  /** The last right answer has been celebrated, so the ending can show. */
  const [cheered, setCheered] = useState(false);
  const asking = problem?.mode === "explore" && !cheered;
  const send = (more?: Partial<EquationResponse>, options?: { hold: boolean }) => {
    const response: EquationResponse = { moves: history.flatMap((h) => h.code ?? []), ...more };
    practice?.submit(response, options);
  };
  // In a practice set, the moves are the answer, sent once the equation is finished. Explore asks its questions first.
  const sent = useRef<typeof history | null>(null);
  useEffect(() => {
    if (!mixed || !done || animating || sent.current === history) return;
    sent.current = history;
    send();
  });
  // The search can take a while, so it runs only once typing pauses, and has a time limit.
  // Running it on every keystroke froze the page long enough for keys to repeat on their own.
  const [par, setPar] = useState<number | null>(problem?.fewest ?? null);
  useEffect(() => {
    if (mixed) return; // the problem says, when it matters
    const t = window.setTimeout(() => setPar(shortestPath(start, 9, 20000, PAR_BUDGET_MS)), PAR_DELAY_MS);
    return () => window.clearTimeout(t);
  }, [start, mixed]);

  const levelIndex = practice ? -1 : LEVELS.findIndex((l) => l.eq === p.equation);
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
      <button disabled={(moves === 0 && !animating) || (asking && practice!.over)} onClick={solver.undo}>
        Undo
      </button>
      <button disabled={(moves === 0 && !animating) || (asking && practice!.over)} onClick={solver.restart}>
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

  const goal =
    problem?.mode === "avoid"
      ? "Goal: get $x$ by itself. Some options are common mistakes, so check where each one leads."
      : problem?.mode === "shortest"
        ? `Goal: solve it in ${par} ${par === 1 ? "move" : "moves"}, the fewest possible. Watch out: an option may be a mistake.`
        : "Goal: get $x$ by itself on one side. Click any term to see what you can do with it.";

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
                  {p.showWhy && caption.why && !(asking && done) && (
                    <TexText className="eqv-why">{caption.why}</TexText>
                  )}
                </>
              ) : (
                <TexText className="eqv-why">
                  {`${goal}${levelIndex >= 0 ? ` (${LEVELS[levelIndex].note})` : ""}`}
                </TexText>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <div className="eqv-bottom">
        {done && !animating && asking ? (
          <Questions
            questions={problem!.questions!}
            // Each answer is marked where it was given, so the result below waits for the last one.
            onAnswers={(answers) => send({ answers }, { hold: true })}
            onCheered={() => {
              setCheered(true);
              practice!.showResult();
            }}
          />
        ) : done && !animating ? (
          <SolutionSummary
            status={solver.status}
            start={start}
            aside={parMsg && <span className="eqv-par">{parMsg}</span>}
          >
            {problem?.mode === "shortest" && <PathReview path={history.map((h) => h.eq)} />}
            <div className="row">
              <button onClick={solver.restart}>Try another path</button>
              {next && !practice && !isLocked("equation") && (
                <button className="primary" onClick={() => setParam("equation", next.eq)}>
                  Next puzzle →
                </button>
              )}
            </div>
          </SolutionSummary>
        ) : mixed ? (
          <MixedOptions solver={solver} problem={problem!} onSlip={(slip) => send({ slip })} />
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

      <StepHistory
        history={history}
        activeIndex={moves}
        onPick={solver.goTo}
        disabled={animating || (asking && practice!.over)}
      />
    </Shell>
  );
}

export default defineVisualization({ meta, params, Component: SolvingEquations });
