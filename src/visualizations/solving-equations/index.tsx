import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Stage, useStageSize } from "../../components/Stage";
import { Tex, TexText } from "../../components/Tex";
import { smooth } from "../../core/animation";
import { defineVisualization } from "../../core/defineVisualization";
import type { VisualizationProps } from "../../core/types";
import { C } from "../../theme/colors";
import { EquationView } from "./EquationView";
import { LEVELS } from "./levels";
import meta from "./meta";
import {
  equationTex,
  evalSide,
  parseEquation,
  parseTerm,
  sideTex,
  status as statusOf,
  substitutedTex,
  type Equation,
  type Side,
} from "./model";
import {
  addToBoth,
  globalOptions,
  itemOptions,
  scaleBoth,
  shortestPath,
  type Frame,
  type MoveOption,
  type MoveResult,
  type Tag,
} from "./moves";
import { isZero, rat, ratTex, type Rat } from "./rational";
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
const TAG_LABEL: Record<Tag, string> = { shortcut: "shortcut", both: "both sides", structure: "structure" };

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
function Shell({ params: p, setParam, isLocked, children, right }: Props & { children: React.ReactNode; right?: React.ReactNode }) {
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

interface Step {
  eq: Equation;
  label: string;
  why?: string;
}

function Puzzle(props: Props & { start: Equation }) {
  const { start, params: p, setParam, isLocked } = props;
  const { height } = useStageSize();

  const [history, setHistory] = useState<Step[]>([{ eq: start, label: "Start" }]);
  const [frame, setFrame] = useState<Frame | null>(null); // non-null while a move is playing
  const [active, setActive] = useState<MoveResult | null>(null);
  const [selected, setSelected] = useState<{ side: Side; id: string } | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const timers = useRef<number[]>([]);

  const par = useMemo(() => shortestPath(start), [start]);
  const current = history[history.length - 1];
  const st = statusOf(current.eq);
  const moves = history.length - 1;
  const animating = frame !== null;
  const done = st.kind !== "solving";

  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  useEffect(() => clearTimers, []);

  const play = (m: MoveResult) => {
    clearTimers();
    setSelected(null);
    setHint(null);
    setActive(m);
    m.frames.forEach((f, i) => timers.current.push(window.setTimeout(() => setFrame(f), i * FRAME_MS)));
    timers.current.push(
      window.setTimeout(() => {
        setFrame(null);
        setActive(null);
        setHistory((h) => [...h, { eq: m.result, label: m.label, why: m.why }]);
      }, m.frames.length * FRAME_MS),
    );
  };

  const goTo = (index: number) => {
    clearTimers();
    setFrame(null);
    setActive(null);
    setSelected(null);
    setHint(null);
    setHistory((h) => h.slice(0, index + 1));
  };

  const pick = (side: Side, id: string, inner: boolean) => {
    if (animating || done) return;
    if (selected?.id === id && !inner) {
      setSelected(null);
      setHint(null);
      return;
    }
    setSelected({ side, id });
    const item = current.eq[side].find((i) => i.id === id);
    setHint(
      inner && item?.type === "group"
        ? `That term is inside parentheses, so it's tied to the rest of the group: the whole group is multiplied by $${ratTex(item.factor)}$. Work on the group as one piece.`
        : null,
    );
  };

  // Escape clears the selection.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelected(null);
        setHint(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const shown: Frame = frame ?? { eq: current.eq };
  const selectedItem = selected && current.eq[selected.side].find((i) => i.id === selected.id);
  const options: MoveOption[] = selected ? itemOptions(current.eq, selected.side, selected.id) : globalOptions(current.eq);

  const levelIndex = LEVELS.findIndex((l) => l.eq === p.equation);
  const next = levelIndex >= 0 && levelIndex < LEVELS.length - 1 ? LEVELS[levelIndex + 1] : null;

  const caption = active ?? (moves > 0 ? current : null);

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
      <button disabled={moves === 0 && !animating} onClick={() => goTo(Math.max(0, history.length - 2))}>
        Undo
      </button>
      <button disabled={moves === 0 && !animating} onClick={() => goTo(0)}>
        Restart
      </button>
    </div>
  );

  return (
    <Shell {...props} right={right}>
      <div className="eqv-main">
        <EquationView
          frame={shown}
          selected={selected?.id ?? null}
          interactive={!animating && !done}
          structure={p.showStructure}
          status={animating ? { kind: "solving" } : st}
          baseFont={height / 8.5}
          onPick={pick}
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
          <Result status={st} start={start} moves={moves} par={p.showPar ? par : null} onRestart={() => goTo(0)} onNext={next && !isLocked("equation") ? () => setParam("equation", next.eq) : null} />
        ) : (
          <div className={`eqv-options${animating ? " busy" : ""}`}>
            {hint && <TexText className="eqv-hint">{hint}</TexText>}
            <div className="eqv-options-head">
              {selectedItem ? (
                <>
                  With <Tex>{sideTex([selectedItem])}</Tex> you can:
                </>
              ) : (
                "Click a term, or work on the whole equation:"
              )}
            </div>
            <div className="eqv-option-list">
              {options.map((o) => (
                <button key={o.key} className={`eqv-option t-${o.tag}`} disabled={animating} onClick={() => play(o.run())}>
                  <span className="eqv-tag">{TAG_LABEL[o.tag]}</span>
                  <TexText>{o.label}</TexText>
                </button>
              ))}
              {selectedItem && (
                <button className="eqv-option ghost" onClick={() => (setSelected(null), setHint(null))}>
                  Cancel
                </button>
              )}
            </div>
            {!selectedItem && p.freeMoves && <FreeMove eq={current.eq} disabled={animating} onPlay={play} />}
          </div>
        )}
      </div>

      <History history={history} activeIndex={history.length - 1} onPick={goTo} disabled={animating} />
    </Shell>
  );
}

/** "Do anything to both sides": the moves that aren't suggested, for students who want to experiment. */
function FreeMove({ eq, disabled, onPlay }: { eq: Equation; disabled: boolean; onPlay: (m: MoveResult) => void }) {
  const [op, setOp] = useState<"+" | "-" | "*" | "/">("+");
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const apply = (e: React.FormEvent) => {
    e.preventDefault();
    const r = parseTerm(text);
    if (!r.ok) return setMsg(r.error);
    const t = r.term;
    if (op === "+" || op === "-") {
      setMsg(null);
      setText("");
      return onPlay(addToBoth(eq, t.kind, op === "+" ? t.coef : rat(-t.coef.n, t.coef.d)));
    }
    if (t.kind === "x") {
      return setMsg("Multiplying or dividing by $x$ would create $x^2$ or $\\frac{1}{x}$: a different kind of equation.");
    }
    if (isZero(t.coef)) {
      return setMsg(
        op === "*"
          ? "Multiplying both sides by $0$ turns every equation into $0 = 0$. That's true, but all the information about $x$ is destroyed, so it's not allowed!"
          : "Dividing by $0$ isn't defined.",
      );
    }
    setMsg(null);
    setText("");
    onPlay(scaleBoth(eq, op === "*" ? "mul" : "div", t.coef));
  };

  return (
    <form className="eqv-free" onSubmit={apply}>
      <span className="eqv-why">Or try anything:</span>
      <select value={op} onChange={(e) => setOp(e.target.value as typeof op)} aria-label="Operation">
        <option value="+">add</option>
        <option value="-">subtract</option>
        <option value="*">multiply by</option>
        <option value="/">divide by</option>
      </select>
      <input type="text" value={text} placeholder="5 or 2x" onChange={(e) => (setText(e.target.value), setMsg(null))} aria-label="Amount" />
      <button type="submit" disabled={disabled || !text.trim()}>
        on both sides
      </button>
      {msg && <TexText className="eqv-hint">{msg}</TexText>}
    </form>
  );
}

function History({ history, activeIndex, onPick, disabled }: { history: Step[]; activeIndex: number; onPick: (i: number) => void; disabled: boolean }) {
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [history.length]);
  return (
    <aside className="eqv-history" aria-label="Your steps">
      <div className="eqv-history-title">Your path</div>
      {history.map((s, i) => (
        <motion.button
          key={i}
          className={`eqv-step${i === activeIndex ? " current" : ""}`}
          disabled={disabled || i === activeIndex}
          onClick={() => onPick(i)}
          title={i === activeIndex ? undefined : "Go back to this step and try a different path"}
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.4, ease: smooth }}
        >
          <span className="eqv-step-n">{i}</span>
          <Tex>{equationTex(s.eq)}</Tex>
        </motion.button>
      ))}
      <div ref={endRef} />
      {history.length > 1 && <p className="eqv-why eqv-history-tip">Click an earlier step to branch off from there.</p>}
    </aside>
  );
}

function Result({
  status: st,
  start,
  moves,
  par,
  onRestart,
  onNext,
}: {
  status: ReturnType<typeof statusOf>;
  start: Equation;
  moves: number;
  par: number | null;
  onRestart: () => void;
  onNext: (() => void) | null;
}) {
  const sides = (x: Rat) => `${ratTex(evalSide(start.left, x))} \\text{ and } ${ratTex(evalSide(start.right, x))}`;

  let headline: React.ReactNode;
  let body: React.ReactNode;
  if (st.kind === "solved") {
    const v = st.value;
    const l = evalSide(start.left, v);
    headline = <Tex>{`x = \\color{${C.YELLOW}}{${ratTex(v)}}`}</Tex>;
    body = (
      <div className="eqv-check">
        <span className="eqv-why">Check it in the original:</span> <Tex>{substitutedTex(start, v, C.YELLOW)}</Tex>
        <Tex>{`\\quad\\Rightarrow\\quad ${ratTex(l)} = ${ratTex(evalSide(start.right, v))}\\;\\color{${C.GREEN}}{\\checkmark}`}</Tex>
      </div>
    );
  } else if (st.kind === "none") {
    headline = <TexText>{`$${ratTex(st.left)} = ${ratTex(st.right)}$ is never true!`}</TexText>;
    body = (
      <TexText className="eqv-why">
        {`The $x$'s cancelled out completely, which means no value of $x$ can balance the original equation. Try some: with $x = 0$ the sides are $${sides(rat(0))}$; with $x = 10$ they are $${sides(rat(10))}$. They never meet.`}
      </TexText>
    );
  } else if (st.kind === "all") {
    headline = <TexText>{`$${ratTex(st.value)} = ${ratTex(st.value)}$ is always true!`}</TexText>;
    body = (
      <TexText className="eqv-why">
        {`The $x$'s cancelled and what's left balances, so every value of $x$ works. With $x = 0$ the sides are $${sides(rat(0))}$; with $x = 10$ they are $${sides(rat(10))}$. The two sides are the same expression in disguise.`}
      </TexText>
    );
  }

  let parMsg: string | null = null;
  if (par !== null) {
    if (moves <= par) parMsg = `★ ${moves} moves: that's the fewest possible. Is there a different path that's just as short?`;
    else parMsg = `You used ${moves} moves. There's a path with only ${par}. Can you find it?`;
  }

  return (
    <motion.div className="eqv-result" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: smooth, delay: 0.4 }}>
      <div className="eqv-result-head">
        <span className="eqv-headline">{headline}</span>
        {parMsg && <span className="eqv-par">{parMsg}</span>}
      </div>
      {body}
      <div className="row">
        <button onClick={onRestart}>Try another path</button>
        {onNext && (
          <button className="primary" onClick={onNext}>
            Next puzzle →
          </button>
        )}
      </div>
    </motion.div>
  );
}

export default defineVisualization({ meta, params, Component: SolvingEquations });
