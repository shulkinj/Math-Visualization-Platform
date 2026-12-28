import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Stage, TallStage, useStageFont, useStageSize } from "../Stage";
import { TexText } from "../Tex";
import { smooth } from "../../core/animation";
import type { PracticeProps } from "../../core/practice";
import { shortestPath, type Equation, type ParseResult } from "../../core/algebra";
import type { EquationMistake, Graph, SolvingProblem, SolvingResponse } from "../../core/solving";
import { EquationView, MoveOptions, SolutionSummary, StepHistory, useEquationSolver } from "../equation";
import { GraphAnswer } from "./GraphAnswer";
import { InequalitySummary } from "./InequalitySummary";
import { MixedOptions, PathReview, Questions, SpotMistake } from "./PracticeModes";
import "./styles.css";

/** What makes one solving activity different from another. */
export interface SolverKind {
  noun: "equation" | "inequality";
  read: (text: string) => ParseResult;
  /** Built-in puzzles, in order of difficulty. */
  levels: readonly { eq: string; note: string }[];
  /** What to tell a student about each mistake. */
  mistakes: Readonly<Record<string, EquationMistake>>;
}

/** The part of an activity's props this needs. `equation` holds the equation or inequality as typed. */
interface Props {
  kind: SolverKind;
  params: {
    equation: string;
    showWhy: boolean;
    showPar: boolean;
    showStructure: boolean;
    freeMoves: boolean;
    /** Inequalities only. */
    showGraph?: boolean;
  };
  setParam: (key: "equation", value: string) => void;
  isLocked: (key: "equation") => boolean;
  practice?: PracticeProps;
}
const FRAME_MS = 800;
/** Wait this long after the last keystroke before searching for the fewest moves. */
const PAR_DELAY_MS = 350;
/** Give up on the fewest-moves search after this long, so the page never freezes. */
const PAR_BUDGET_MS = 120;

/** A practice set chooses the equation, and its mode adds to what a guest sees. See PracticeModes.tsx. */
export function SolverActivity(props: Props) {
  const { practice, kind } = props;
  if (!practice) return <Activity {...props} />;
  const { equation, mode } = practice.problem as SolvingProblem;
  if (mode === "spot")
    return <SpotMistake practice={practice as PracticeProps<SolvingProblem, SolvingResponse>} read={kind.read} />;
  return <Activity {...props} params={{ ...props.params, equation }} />;
}

function Activity(props: Props) {
  const { read, noun } = props.kind;
  const { equation } = props.params;
  const parsed = useMemo(() => read(equation), [read, equation]);
  const stage = (
    <Stage>
      <MotionConfig reducedMotion="user">
        {parsed.ok ? (
          // Keyed by the equation, so changing it starts a fresh puzzle.
          <Puzzle key={props.params.equation} start={parsed.eq} {...props} />
        ) : (
          <Shell {...props}>
            <div className="eqv-main">
              <p className="eqv-error">
                Can't read that {noun} yet: {parsed.error}
              </p>
            </div>
          </Shell>
        )}
      </MotionConfig>
    </Stage>
  );
  // The number line needs the height, so on an upright phone guests get it too.
  return noun === "inequality" ? <TallStage.Provider value={true}>{stage}</TallStage.Provider> : stage;
}

/** Root layout and level picker, shared by the puzzle and the error screen. */
function Shell({
  kind,
  params: p,
  setParam,
  isLocked,
  practice,
  children,
  right,
}: Props & { children: React.ReactNode; right?: React.ReactNode }) {
  const font = useStageFont(31, 11);
  return (
    <div
      className={`eqv-root${practice ? " practice" : ""}${practice || kind.noun === "inequality" ? " roomy" : ""}`}
      style={{ fontSize: font }}
    >
      <div className="eqv-top">
        {!isLocked("equation") && !practice && (
          <div className="eqv-levels" role="group" aria-label="Puzzles">
            {kind.levels.map((l, i) => (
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
  const { kind, start, params: p, setParam, isLocked, practice } = props;
  const LEVELS = kind.levels;
  const Summary = start.rel ? InequalitySummary : SolutionSummary;
  const { width, height } = useStageSize();
  const solver = useEquationSolver(start, { frameMs: FRAME_MS });
  const { history, moves, animating, done, caption } = solver;
  const problem = practice ? (practice.problem as SolvingProblem) : null;
  const mixed = problem?.mode === "avoid" || problem?.mode === "shortest";
  /** The last right answer has been celebrated, so the ending can show. */
  const [cheered, setCheered] = useState(false);
  /** A story's first question, and the graph, once they're right. */
  const [setup, setSetup] = useState<number | null>(null);
  const [begun, setBegun] = useState(!problem?.setup);
  const [graph, setGraph] = useState<Graph | null>(null);
  const graphing = !!problem?.graph && !graph;
  const asking = (problem?.mode === "explore" || !!problem?.graph) && !cheered;
  const send = (more?: Partial<SolvingResponse>, options?: { hold: boolean }) => {
    const response: SolvingResponse = {
      moves: history.flatMap((h) => h.code ?? []),
      ...(setup !== null && { setup }),
      ...(graph && { graph }),
      ...more,
    };
    practice?.submit(response, options);
  };
  // In a practice set, the moves are the answer, sent once the equation is finished. A graph or questions come first.
  const sent = useRef<typeof history | null>(null);
  useEffect(() => {
    if (!mixed || problem?.graph || !done || animating || sent.current === history) return;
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
        ? `★ ${moves} ${moves === 1 ? "move" : "moves"}: that's the fewest possible. Is there a different path that's just as short?`
        : `You used ${moves} moves. There's a path with only ${par}. Can you find it?`;
  }

  const goal =
    problem?.mode === "avoid"
      ? "Goal: get $x$ by itself. Some options are common mistakes, so check where each one leads."
      : problem?.mode === "shortest"
        ? `Goal: solve it in ${par} ${par === 1 ? "move" : "moves"}, the fewest possible. Watch out: an option may be a mistake.`
        : "Goal: get $x$ by itself on one side. Click any term to see what you can do with it.";

  if (problem?.setup && !begun)
    return (
      <Shell {...props}>
        <div className="eqv-main">
          <p className="eqv-story first">{problem.story}</p>
        </div>
        <div className="eqv-bottom">
          <Questions
            heading={`First, choose the ${kind.noun}`}
            questions={[problem.setup]}
            mistakes={kind.mistakes}
            onAnswers={([choice]) => {
              if (problem.setup!.choices[choice].mistake) send({ setup: choice });
              else setSetup(choice);
            }}
            onCheered={() => setBegun(true)}
          />
        </div>
      </Shell>
    );

  return (
    <Shell {...props} right={right}>
      <div className="eqv-main">
        {problem?.story && <p className="eqv-story">{problem.story}</p>}
        <EquationView
          frame={solver.frame}
          selected={solver.selected?.id ?? null}
          interactive={!animating && !done}
          structure={p.showStructure}
          status={solver.viewStatus}
          baseFont={Math.min(width / 6.5, height / (start.rel ? 10 : 8.5))}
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
                <TexText className="eqv-why eqv-goal">
                  {`${goal}${levelIndex >= 0 ? ` (${LEVELS[levelIndex].note})` : ""}`}
                </TexText>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <div className="eqv-bottom">
        {done && !animating && graphing ? (
          <GraphAnswer
            answer={solver.status}
            seed={p.equation}
            onWrong={(g) => send({ graph: g })}
            // Explore still has questions to ask, so a right graph is sent with their answers.
            onRight={(g) => problem!.mode !== "explore" && send({ graph: g }, { hold: true })}
            onCheered={(g) => {
              setGraph(g);
              if (problem!.mode === "explore") return;
              setCheered(true);
              practice!.showResult();
            }}
          />
        ) : done && !animating && asking ? (
          <Questions
            questions={problem!.questions!}
            mistakes={kind.mistakes}
            // Each answer is marked where it was given, so the result below waits for the last one.
            onAnswers={(answers) => send({ answers }, { hold: true })}
            onCheered={() => {
              setCheered(true);
              practice!.showResult();
            }}
          />
        ) : done && !animating ? (
          <Summary
            status={solver.status}
            start={start}
            showGraph={p.showGraph}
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
          </Summary>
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
