import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Stage, useStageFont } from "../../components/Stage";
import { Tex, TexText } from "../../components/Tex";
import { WhyButton } from "../../components/why";
import { smooth } from "../../core/animation";
import { defineVisualization } from "../../core/defineVisualization";
import type { VisualizationProps } from "../../core/types";
import { C } from "../../theme/colors";
import { FractionScene, type Anim } from "./FractionScene";
import { flipCaption, flipPhases, FlipWork } from "./FlipWork";
import { WORK_PHASES, WorkingExpression } from "./FracWork";
import { LEVELS, TOPICS, type Topic } from "./levels";
import {
  applyMove,
  canEdit,
  candidateMoves,
  countChoices,
  divisorsOf,
  fewestMoves,
  fracTex,
  isDone,
  lowest,
  mixedTex,
  parseProblem,
  pieceName,
  splitLimit,
  SPLITS,
  startState,
  stateTex,
  value,
  type Caption,
  type FState,
  type Frac,
  type Move,
  type Problem,
  type Which,
} from "./logic";
import { Intro } from "./Intro";
import meta from "./meta";
import type { FractionProblem } from "./practice";
import "./styles.css";

const params = {
  problem: {
    type: "text",
    label: "Problem",
    default: LEVELS.add[0].problem,
    hint: "Add, subtract, multiply or divide two fractions (1/2 + 1/3, 5/6 − 1/3, 2/3 × 3/4, 3/4 ÷ 1/8), or give one fraction to simplify (6/8). Whole numbers work too: 2 ÷ 2/3.",
  },
  showIntro: { type: "boolean", label: "Show the splitting and grouping intro when opened", default: true },
  showWhy: { type: "boolean", label: "Explain why each move works", default: true },
  showPar: { type: "boolean", label: "Show the fewest possible moves", default: true },
  showMixed: { type: "boolean", label: "Show answers over 1 as mixed numbers", default: true },
  showTricks: { type: "boolean", label: "Offer the tempting wrong way to add", default: true },
} as const;

type Props = VisualizationProps<typeof params> & { onIntro: () => void };

/** Whether the intro has been shown since the page loaded, so coming back from the gallery skips it. */
let introShown = false;

const COLORS = { a: C.BLUE, b: C.YELLOW, r: C.GREEN };
/** How long each kind of move animates, so clicks wait for it to finish. */
const BUSY_MS: Record<Move["kind"], number> = {
  split: 2450,
  group: 3450,
  combine: 2300,
  naive: 0,
  across: 2900,
  count: 1000,
};

const topicOf = (p: Problem): Topic => (p.op === "sub" ? "add" : p.op);

function FractionsExplorer(given: VisualizationProps<typeof params>) {
  const { practice } = given;
  const problem: string = practice ? (practice.problem as FractionProblem).problem : given.params.problem;
  const parsed = useMemo(() => parseProblem(problem), [problem]);
  const [intro, setIntro] = useState(given.params.showIntro && !introShown);
  const props: Props = { ...given, onIntro: () => setIntro(true) };
  return (
    <Stage>
      <MotionConfig reducedMotion="user">
        <div inert={intro}>
          {parsed.ok ? (
            // Keyed by the problem, so changing it starts fresh.
            <Puzzle key={problem} problem={parsed.problem} {...props} />
          ) : (
            <Shell {...props} topic={null}>
              <div className="fx-main">
                <p className="fx-error">Can't read that problem yet: {parsed.error}.</p>
              </div>
            </Shell>
          )}
        </div>
        {intro && (
          <Intro
            onClose={() => {
              introShown = true;
              setIntro(false);
            }}
          />
        )}
      </MotionConfig>
    </Stage>
  );
}

/** Root layout, topic tabs and puzzle picker. */
function Shell({
  params: p,
  setParam,
  isLocked,
  onIntro,
  practice,
  topic,
  children,
  right,
  aside,
}: Props & { topic: Topic | null; children: React.ReactNode; right?: React.ReactNode; aside?: React.ReactNode }) {
  const font = useStageFont(33, 11);
  const shown = topic ?? "add";
  return (
    <div className={`fx-root${practice ? " practice" : ""}`} style={{ fontSize: font }}>
      <div className="fx-top">
        {!isLocked("problem") && !practice && (
          <>
            <div className="fx-tabs" role="tablist" aria-label="Topics">
              {TOPICS.map((t) => (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={t.id === topic}
                  className={t.id === topic ? "active" : ""}
                  onClick={() => t.id !== topic && setParam("problem", LEVELS[t.id][0].problem)}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="fx-levels" role="group" aria-label="Puzzles">
              {LEVELS[shown].map((l, i) => (
                <button
                  key={l.problem}
                  className={`fx-level${p.problem === l.problem ? " active" : ""}`}
                  title={`${l.problem}: ${l.note}`}
                  onClick={() => setParam("problem", l.problem)}
                >
                  {i + 1}
                </button>
              ))}
            </div>
          </>
        )}
        <button className="fx-intro-btn" onClick={onIntro} title="How splitting and grouping work">
          How it works
        </button>
        <span className="fx-spacer" />
        {right}
      </div>
      {children}
      {aside}
    </div>
  );
}

interface Entry {
  state: FState;
  /** The move that led here, if any. */
  move: Move | null;
  caption: Caption | null;
}

function Puzzle(props: Props & { problem: Problem }) {
  const { problem, params: p, setParam, isLocked, practice } = props;
  const start = useMemo(() => startState(problem), [problem]);
  const [history, setHistory] = useState<Entry[]>([{ state: start, move: null, caption: null }]);
  const [index, setIndex] = useState(0);
  const [anim, setAnim] = useState<Anim | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  /** A grouping that was tried and does not fit, to show on the bars. */
  const [misfit, setMisfit] = useState<{ which: Which; k: number; again: number } | null>(null);
  /** Goes up with every refusal and hint, so that the same words arrive afresh and no click seems to do nothing. */
  const [said, setSaid] = useState(0);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  /** How far through the working (× k, or cancelling) a split or group has got. */
  const [phase, setPhase] = useState(0);
  const timers = useRef<number[]>([]);
  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };
  useEffect(() => clearTimers, []);

  const entry = history[index];
  const s = entry.state;
  // While a split or group is being worked out, everything but the working still shows the state before it.
  const work = busy && anim && (anim.move.kind === "split" || anim.move.kind === "group") ? anim.move : null;
  /** Whether the state on screen was reached by measuring (dividing), whose working can be replayed. */
  const measured = problem.op === "div" && entry.move?.kind === "combine";
  const flipping = busy && measured;
  const before = work || flipping ? history[index - 1].state : s;
  const barsReady = !work || phase >= WORK_PHASES[work.kind].length;
  const shownStep = barsReady ? index : index - 1;
  const shownMove = history[shownStep].move;
  const shownPrev = shownMove ? { state: history[shownStep - 1].state, move: shownMove } : null;
  const trying = !barsReady && work?.kind === "group" ? work : misfit;
  const done = isDone(problem, s) && !work && !flipping;
  const par = useMemo(() => fewestMoves(problem), [problem]);
  const topic = topicOf(problem);
  const levels = LEVELS[topic];
  const levelIndex = practice ? -1 : levels.findIndex((l) => l.problem === p.problem);
  const next = levelIndex >= 0 && levelIndex < levels.length - 1 ? levels[levelIndex + 1] : null;
  const moves = index;

  // Practice: a finished path is sent at once, but the result waits until the bars have shown it.
  const showResult = practice?.showResult;
  const finished = !busy && (done || !!practice?.over);
  useEffect(() => {
    if (finished) showResult?.();
  }, [finished, showResult]);
  const send = (m: Move, hold: boolean) =>
    practice?.submit({ moves: [...history.slice(1, index + 1).map((h) => h.move!), m] }, { hold });

  const play = (m: Move) => {
    if (busy) return;
    setHint(null);
    setMisfit(null);
    const r = applyMove(problem, s, m);
    if (!r.ok) {
      send(m, false);
      setSaid(said + 1);
      if (m.kind === "group") setMisfit({ which: m.which, k: m.k, again: said + 1 });
      setFeedback(r.feedback);
      return;
    }
    if (isDone(problem, r.state)) send(m, true);
    setFeedback(null);
    setHistory((h) => [...h.slice(0, index + 1), { state: r.state, move: m, caption: r.caption }]);
    setIndex(index + 1);
    setAnim({ key: Date.now(), move: m });
    if (problem.op === "div" && m.kind === "combine") return showFlip(r.state);
    setBusy(true);
    clearTimers();
    setPhase(0);
    if (m.kind === "split" || m.kind === "group")
      WORK_PHASES[m.kind].forEach((ms, i) => timers.current.push(window.setTimeout(() => setPhase(i + 1), ms)));
    timers.current.push(window.setTimeout(() => setBusy(false), BUSY_MS[m.kind]));
  };
  /** Dividing: the bars are measured, then the second fraction flips and the shared bottom cancels. */
  const showFlip = (state: FState, skipBars = false) => {
    clearTimers();
    setFeedback(null);
    setHint(null);
    setBusy(true);
    setPhase(skipBars ? 1 : 0);
    const times = flipPhases(state.a, state.b!, skipBars);
    times.slice(0, -1).forEach((ms, i) => ms > 0 && timers.current.push(window.setTimeout(() => setPhase(i + 1), ms)));
    timers.current.push(window.setTimeout(() => setBusy(false), times[times.length - 1]));
  };
  const skip = () => {
    clearTimers();
    setBusy(false);
  };
  const replay = (
    <button onClick={() => showFlip(s, true)} title="Watch dividing turn into multiplying again">
      ↻ See the flip again
    </button>
  );
  const goTo = (i: number) => {
    clearTimers();
    setBusy(false);
    setIndex(i);
    setAnim(null);
    setMisfit(null);
    setFeedback(null);
    setHint(null);
  };
  const restart = () => {
    goTo(0);
    setHistory((h) => h.slice(0, 1));
  };
  const showHint = () => {
    practice?.useHint();
    // The last refusal would cover the hint.
    setFeedback(null);
    setMisfit(null);
    setSaid(said + 1);
    const left = fewestMoves(problem, s);
    if (left === null) return setHint("Try grouping or splitting the pieces.");
    const best = candidateMoves(problem, s).find((m) => {
      const r = applyMove(problem, s, m);
      return r.ok && (isDone(problem, r.state) ? 0 : fewestMoves(problem, r.state)) === left - 1;
    });
    setHint(best ? describe(problem, s, best) : null);
  };

  const right = (
    <div className="fx-score">
      <span>
        Moves <b>{moves}</b>
      </span>
      {p.showPar && par !== null && (
        <span title="The fewest moves that can finish this puzzle">
          Fewest possible <b>{par}</b>
        </span>
      )}
      <button disabled={moves === 0} onClick={() => goTo(index - 1)}>
        Undo
      </button>
      <button disabled={moves === 0} onClick={restart}>
        Restart
      </button>
    </div>
  );

  const caption = entry.caption;
  return (
    <Shell
      {...props}
      topic={topic}
      right={right}
      aside={
        <History
          problem={problem}
          history={work || flipping ? history.slice(0, index) : history}
          index={work || flipping ? index - 1 : index}
          onPick={goTo}
          disabled={busy}
        />
      }
    >
      <div className="fx-expr" aria-live="polite">
        {work ? (
          <WorkingExpression problem={problem} before={before} work={work} phase={phase} colors={COLORS} />
        ) : flipping ? (
          <FlipWork a={s.a} b={s.b!} phase={phase} colors={COLORS} />
        ) : (
          <Tex>{stateTex(problem, s, COLORS) + (done && p.showMixed ? mixedSuffix(problem, s) : "")}</Tex>
        )}
      </div>
      <div className="fx-main">
        <FractionScene
          problem={problem}
          state={barsReady ? s : before}
          colors={COLORS}
          anim={barsReady ? anim : null}
          step={shownStep}
          prev={shownPrev}
          trying={trying}
          hideAnswer={flipping}
        />
      </div>
      <div className="fx-caption">
        <AnimatePresence mode="wait">
          <motion.div
            key={feedback || hint ? `said${said}` : flipping ? `flip${phase}` : `${index}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25, ease: smooth }}
          >
            {feedback ? (
              <TexText className="fx-feedback">{feedback}</TexText>
            ) : hint ? (
              <TexText className="fx-hint">{`Hint: ${hint}`}</TexText>
            ) : flipping ? (
              <TexText>{flipCaption(s.a, s.b!, phase)}</TexText>
            ) : caption ? (
              <>
                <TexText>{caption.label}</TexText>
                {p.showWhy && caption.why && <TexText className="fx-why">{caption.why}</TexText>}
              </>
            ) : (
              <TexText className="fx-why">
                {intro(problem) + (levelIndex >= 0 ? ` (${levels[levelIndex].note})` : "")}
              </TexText>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="fx-bottom">
        {flipping ? (
          <div className="fx-actions">
            <span className="fx-spacer" />
            <button onClick={skip}>Skip to the answer</button>
          </div>
        ) : done ? (
          <Summary problem={problem} state={s} moves={moves} par={p.showPar ? par : null}>
            {measured && replay}
            {!practice && <button onClick={restart}>Try another path</button>}
            {next && !practice && !isLocked("problem") && (
              <button className="primary" onClick={() => setParam("problem", next.problem)}>
                Next puzzle →
              </button>
            )}
          </Summary>
        ) : (
          <Moves
            problem={problem}
            state={before}
            busy={busy}
            tricks={p.showTricks}
            onPlay={play}
            onHint={showHint}
            seed={index}
            extra={measured ? replay : null}
          />
        )}
      </div>
    </Shell>
  );
}

/* ------------------------------------------------------------------ words */

function intro(p: Problem): string {
  switch (p.op) {
    case "reduce":
      return "Make the pieces as big as you can without changing the amount: group them so the shading fills whole groups.";
    case "add":
    case "sub":
      return `Goal: ${p.op === "add" ? "add" : "subtract"} the fractions. You can only count pieces together when they're the same size, so split pieces until they match.`;
    case "mul":
      return `What is $${fracTex(p.a)}$ of $${fracTex(p.b!)}$? The yellow part of the square is $${fracTex(p.b!)}$. Take $${fracTex(p.a)}$ of that part.`;
    case "div":
      return `How many $${fracTex(p.b!)}$ fit into $${fracTex(p.a)}$? To measure one with the other, the pieces need to be the same size.`;
  }
}

function describe(p: Problem, s: FState, m: Move): string {
  const f = (w: Which) => fracTex(w === "a" ? s.a : w === "b" ? s.b! : s.result!);
  switch (m.kind) {
    case "split":
      return `split each piece of $${f(m.which)}$ into ${m.k}.`;
    case "group":
      return `group the pieces of $${f(m.which)}$ in ${m.k}s: ${m.k} goes into both $${(m.which === "a" ? s.a : m.which === "b" ? s.b! : s.result!).n}$ and $${(m.which === "a" ? s.a : m.which === "b" ? s.b! : s.result!).d}$.`;
    case "combine":
      return p.op === "div"
        ? "the pieces match now, so measure."
        : `the pieces are all ${pieceName(s.a.d)} now, so ${p.op === "add" ? "add" : "take away"}.`;
    case "across":
      return `take $${fracTex(s.a)}$ of the yellow part.`;
    case "count":
      return "count all the small pieces in the square, then the green ones.";
    case "naive":
      return "";
  }
}

function mixedSuffix(p: Problem, s: FState): string {
  const f = p.op === "reduce" ? s.a : s.result;
  if (!f || value(f) <= 1 || f.d === 1) return "";
  return ` = ${mixedTex(f)}`;
}

/* ------------------------------------------------------------------ the moves panel */

function Moves({
  problem: p,
  state: s,
  busy,
  tricks,
  seed,
  onPlay,
  onHint,
  extra,
}: {
  problem: Problem;
  state: FState;
  busy: boolean;
  tricks: boolean;
  seed: number;
  onPlay: (m: Move) => void;
  onHint: () => void;
  extra: React.ReactNode;
}) {
  const rows: { which: Which; f: Frac; color: string }[] = [];
  if (canEdit(p, s, "a")) rows.push({ which: "a", f: s.a, color: COLORS.a });
  if (canEdit(p, s, "b")) rows.push({ which: "b", f: s.b!, color: COLORS.b });
  if (canEdit(p, s, "r")) rows.push({ which: "r", f: s.result!, color: COLORS.r });
  const canSplit = (which: Which) => p.op !== "mul" && which !== "r";

  return (
    <div className="fx-moves">
      {rows.map(({ which, f, color }) => (
        <div className="fx-move-row" key={which}>
          <span className="fx-move-frac" style={{ color }}>
            <Tex>{fracTex(f)}</Tex>
          </span>
          {canSplit(which) && (
            <span className="fx-chips">
              <span className="fx-chip-label">Split each piece into</span>
              {SPLITS.map((k) => (
                <WhyButton
                  key={k}
                  disabled={busy}
                  why={splitLimit(p, s, which, k)}
                  onClick={() => onPlay({ kind: "split", which, k })}
                  title={`${f.n}/${f.d} = ${f.n * k}/${f.d * k}`}
                >
                  {k}
                </WhyButton>
              ))}
            </span>
          )}
          <span className="fx-chips">
            <span className="fx-chip-label">Group pieces in</span>
            {divisorsOf(f.d).length === 0 ? (
              <span className="fx-chip-none">(whole pieces already)</span>
            ) : (
              divisorsOf(f.d).map((k) => (
                <button key={k} disabled={busy} onClick={() => onPlay({ kind: "group", which, k })}>
                  {k}s
                </button>
              ))
            )}
          </span>
        </div>
      ))}

      <div className="fx-actions">
        {(p.op === "add" || p.op === "sub" || p.op === "div") && !s.result && (
          <button className="primary" disabled={busy} onClick={() => onPlay({ kind: "combine" })}>
            {p.op === "add" ? (
              "Add the pieces"
            ) : p.op === "sub" ? (
              "Take away"
            ) : (
              <TexText>{`Measure: how many $${fracTex(s.b!)}$ fit?`}</TexText>
            )}
          </button>
        )}
        {p.op === "add" && tricks && !s.result && s.a.d !== s.b!.d && (
          <button disabled={busy} onClick={() => onPlay({ kind: "naive" })}>
            Add the tops, add the bottoms
          </button>
        )}
        {p.op === "mul" && !s.across && (
          <button className="primary" disabled={busy} onClick={() => onPlay({ kind: "across" })}>
            <TexText>{`Take $${fracTex(s.a)}$ of it`}</TexText>
          </button>
        )}
        {p.op === "mul" && s.across && !s.result && (
          <span className="fx-question">
            <span>What fraction of the whole square is green?</span>
            {countChoices(s, seed).map((g) => (
              <button key={`${g.n}/${g.d}`} disabled={busy} onClick={() => onPlay({ kind: "count", guess: g })}>
                <Tex>{fracTex(g)}</Tex>
              </button>
            ))}
          </span>
        )}
        {extra}
        <span className="fx-spacer" />
        <button className="fx-hint-btn" disabled={busy} onClick={onHint}>
          Hint
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ finishing */

function Summary({
  problem: p,
  state: s,
  moves,
  par,
  children,
}: {
  problem: Problem;
  state: FState;
  moves: number;
  par: number | null;
  children: React.ReactNode;
}) {
  const final = p.op === "reduce" ? s.a : s.result!;
  const big = value(final) > 1 && final.d > 1;
  let extra = "";
  if (p.op === "div") {
    const flip: Frac = { n: p.b!.d, d: p.b!.n };
    extra = `Flipping works on the fractions you started with too: $${fracTex(p.a)} \\times ${fracTex(flip)} = ${fracTex(lowest({ n: p.a.n * flip.n, d: p.a.d * flip.d }))}$. Why should "how many fit?" have the same answer as "times the flipped fraction"?`;
  } else if (p.op === "mul") {
    extra = "Multiply the tops to count the green pieces; multiply the bottoms to count all the pieces in the square.";
  } else if (p.op === "add" || p.op === "sub") {
    extra =
      "Matching the piece sizes is the key move: then the bottoms tell you the size and the tops count the pieces.";
  } else {
    extra = `Same amount, bigger pieces: $${fracTex(p.a)} = ${fracTex(final)}$.`;
  }
  const parMsg =
    par === null
      ? null
      : moves <= par
        ? `★ ${moves} ${moves === 1 ? "move" : "moves"}: the fewest possible!`
        : `You used ${moves} moves. It can be done in ${par}. Can you find a shorter path?`;
  return (
    <motion.div
      className="fx-summary"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: smooth, delay: 0.4 }}
    >
      <div className="fx-summary-text">
        <span className="fx-solved">
          <TexText>{`Done: $${fracTex(p.a)}${p.b ? ` ${p.op === "add" ? "+" : p.op === "sub" ? "-" : p.op === "mul" ? "\\times" : "\\div"} ${fracTex(p.b)}` : ""} = ${fracTex(final)}${big ? ` = ${mixedTex(final)}` : ""}$`}</TexText>
        </span>
        {parMsg && <span className="fx-par">{parMsg}</span>}
        <TexText className="fx-why">{extra}</TexText>
      </div>
      <div className="fx-summary-actions">{children}</div>
    </motion.div>
  );
}

function History({
  problem,
  history,
  index,
  onPick,
  disabled,
}: {
  problem: Problem;
  history: Entry[];
  index: number;
  onPick: (i: number) => void;
  disabled: boolean;
}) {
  const list = useRef<HTMLElement>(null);
  useEffect(() => {
    // Only the list: on a phone it's along the bottom of a page that shouldn't move.
    const el = list.current;
    el?.scrollTo({ top: el.scrollHeight, left: el.scrollWidth, behavior: "smooth" });
  }, [history.length]);
  return (
    <aside ref={list} className="fx-history" aria-label="Your steps">
      <div className="fx-history-title">Your path</div>
      {history.map((h, i) => (
        <motion.button
          key={i}
          className={`fx-step${i === index ? " current" : ""}${i > index ? " later" : ""}`}
          disabled={disabled || i === index}
          onClick={() => onPick(i)}
          title={i === index ? undefined : "Go to this step"}
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.4, ease: smooth }}
        >
          <span className="fx-step-n">{i}</span>
          <Tex>{stateTex(problem, h.state, COLORS)}</Tex>
        </motion.button>
      ))}
      {history.length > 1 && (
        <p className="fx-why fx-history-tip">Click an earlier step to try a different path from there.</p>
      )}
    </aside>
  );
}

export default defineVisualization({ meta, params, Component: FractionsExplorer });
