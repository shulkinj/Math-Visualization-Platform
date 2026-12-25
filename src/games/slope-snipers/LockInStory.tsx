import { LayoutGroup, motion, MotionConfig, useReducedMotion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import { Board, useBoardPixels } from "../../components/board";
import { Tex } from "../../components/Tex";
import { describesLine, gcdInt, lineTex, lineText, mul, parseLine, rat, type Rat } from "../../core/math";
import { C } from "../../theme/colors";
import { equationOf, type Point } from "./board";
import { minus, place, type Draft } from "./EquationBox";
import { Loaded } from "./fleet/FleetBoard";
import { Banner, Sea, timing } from "./fx";
import { Aim, Base, stepSide } from "./SniperBoard";

export interface StoryLine extends Draft {
  kind?: "fire" | "scan";
  /** Can a right answer earn something? */
  earns: boolean;
}

interface Props {
  lines: StoryLine[];
  base: Point;
  slot: number | null;
  size: number;
  unit: "coin" | "point";
  /** Something to remember about these lines, once they're explained. */
  note?: string;
  onDone: () => void;
}

type Step = "pick" | "stack" | "reduce" | "slot" | "intercept" | "fill" | "undefined" | "done";
/** How long each step stays before the next one, in milliseconds. */
const STAY: Record<Step, number> = {
  pick: 700,
  stack: 1300,
  reduce: 1700,
  slot: 1300,
  intercept: 3200,
  fill: 1300,
  undefined: 2200,
  done: 0,
};

/**
 * After a student locks in: their rise and run become a fraction, the fraction becomes a slope, and the slope
 * and y-intercept become the equation. Everything here is about their own locked line, so it gives nothing away.
 */
export function LockInStory(props: Props) {
  const [index, setIndex] = useState(0);
  const { lines, onDone } = props;
  return (
    <MotionConfig reducedMotion="user" transition={{ type: "spring", stiffness: 170, damping: 20 }}>
      <OneLine
        key={index}
        {...props}
        line={lines[index]}
        title={lines.length > 1 ? `Line ${index + 1} of ${lines.length}` : "Your line"}
        next={index + 1 < lines.length ? () => setIndex(index + 1) : onDone}
        last={index + 1 === lines.length}
      />
    </MotionConfig>
  );
}

function OneLine({
  line,
  base,
  slot,
  size,
  unit,
  note,
  title,
  next,
  last,
  onDone,
}: Props & { line: StoryLine; title: string; next: () => void; last: boolean }) {
  const still = useReducedMotion();
  const { rise, run } = line;
  const exact = equationOf(base, line);
  const reduces = run > 0 && gcdInt(rise, run) > 1;
  const whole = run > 0 && rise % run === 0;
  const steps: Step[] =
    run === 0
      ? ["pick", "stack", "undefined", "done"]
      : ["pick", "stack", ...(reduces || whole ? (["reduce"] as const) : []), "slot", "intercept", "fill", "done"];
  const [at, setAt] = useState(still ? steps.length - 1 : 0);
  const step = steps[at];
  useEffect(() => {
    if (at === steps.length - 1) return;
    const t = setTimeout(() => setAt(at + 1), STAY[step]);
    return () => clearTimeout(t);
  }, [at, step, steps.length]);
  const reached = (s: Step) => steps.includes(s) && at >= steps.indexOf(s);

  const g = gcdInt(rise, run);
  const crossing = exact.kind === "slope" ? exact.intercept : null;
  const height = crossing ? crossing.n / crossing.d : 0;
  const onBoard = Math.abs(height) <= size;

  return (
    <div className="ss">
      <Board size={size} label={`Your line: ${lineText(exact)}`}>
        <Sea size={size} />
        <Aim base={base} d={line} slot={slot} size={size} />
        {step === "done" ? <Loaded from={base} line={line} size={size} /> : <Walk from={base} d={line} size={size} />}
        {crossing && reached("intercept") && onBoard && <Crossing from={base} height={height} />}
        <Base at={base} slot={slot} mine aim={line} />
        {step === "done" && <Banner when={0}>{line.kind === "scan" ? "Sonar ready!" : "Locked on!"}</Banner>}
      </Board>
      <aside className="ss-panel ss-story">
        <h2>
          {title}
          {line.kind && `: ${line.kind}`}
        </h2>
        <LayoutGroup>
          <div className="ss-chips">
            <Box label="Rise">
              <Fly id="rise" here={!reached("stack")}>
                {minus(rise)}
              </Fly>
            </Box>
            <Box label="Run">
              <Fly id="run" here={!reached("stack")}>
                {run}
              </Fly>
            </Box>
          </div>

          {reached("stack") && (
            <div className="ss-math">
              <Pop>slope =</Pop>
              <span className="ss-frac">
                <span>
                  <Fly id="rise">{minus(rise)}</Fly>
                  {reduces && reached("reduce") && <Divide by={g} />}
                </span>
                <span className="ss-bar" />
                <span>
                  <Fly id="run">{run}</Fly>
                  {reduces && reached("reduce") && <Divide by={g} />}
                </span>
              </span>
              {exact.kind === "slope" && reached("reduce") && (
                <>
                  <Pop delay={0.5}>=</Pop>
                  <Pop delay={0.6}>
                    <Fly id="m" here={!reached("slot")}>
                      <Value r={exact.slope} />
                    </Fly>
                  </Pop>
                </>
              )}
            </div>
          )}
          {reached("undefined") && (
            <Pop>
              <p>
                You can't divide by 0, so a line straight up and down has no slope. Every point on it has the same x as
                your base, {minus(base[0])}.
              </p>
            </Pop>
          )}
          {exact.kind === "slope" && step !== "pick" && !reached("reduce") && steps.includes("slot") && (
            <Pop delay={0.6}>
              <p className="hint">{reduces || whole ? "Now simplify it." : "Nothing divides both, so it's done."}</p>
            </Pop>
          )}

          {exact.kind === "slope" && reached("slot") && (
            <div className="ss-math ss-line">
              <Pop>y =</Pop>
              <Fly id="m">
                <Value r={exact.slope} />
              </Fly>
              <Pop>x +</Pop>
              {reached("fill") ? (
                <Fly id="b">
                  <Value r={exact.intercept} paren />
                </Fly>
              ) : (
                <Pop>
                  <span className="ss-blank">b</span>
                </Pop>
              )}
            </div>
          )}
          {exact.kind === "slope" && reached("intercept") && (
            <Intercept
              base={base}
              slope={exact.slope}
              intercept={exact.intercept}
              here={!reached("fill")}
              onBoard={onBoard}
            />
          )}
          {step === "done" && (
            <Pop delay={still ? 0 : 0.2}>
              <div className="ss-final">
                <span aria-hidden="true">
                  <Tex>{lineTex(exact)}</Tex>
                </span>
                <span className="ss-sr" role="status">
                  {lineText(exact)}
                </span>
              </div>
              <Verdict line={line} base={base} unit={unit} />
              {note && <p className="ss-storm">{note}</p>}
            </Pop>
          )}
        </LayoutGroup>
        <div className="ss-add">
          {step === "done" ? (
            <button className="primary" autoFocus onClick={next}>
              {last ? "Continue" : "Next line"}
            </button>
          ) : (
            <button onClick={() => setAt(steps.length - 1)}>Show the equation</button>
          )}
          {!last && <button onClick={onDone}>Skip the rest</button>}
        </div>
      </aside>
    </div>
  );
}

function Verdict({ line, base, unit }: { line: StoryLine; base: Point; unit: string }) {
  const typed = line.typed?.trim();
  if (!line.earns || !typed) return null;
  const eq = parseLine(typed);
  return eq && describesLine(eq, base, line) ? (
    <p className="ss-right">✓ You cracked it! +1 {unit}</p>
  ) : (
    <p>You wrote {typed}. Not this one, but it cost you nothing.</p>
  );
}

/** Where b comes from: put the base into y = mx + b. */
function Intercept({
  base: [x, y],
  slope,
  intercept,
  here,
  onBoard,
}: {
  base: Point;
  slope: Rat;
  intercept: Rat;
  here: boolean;
  onBoard: boolean;
}) {
  const product = mul(slope, rat(x));
  return (
    <div className="ss-working">
      <Pop>
        <p className="hint">
          b is the y-intercept: the height where x = 0.
          {!onBoard && " It's off this board, but your base can still find it."}
        </p>
      </Pop>
      <Pop delay={0.5}>
        Your base is {place([x, y])}: {minus(y)} = <Value r={slope} paren /> · {x < 0 ? `(${minus(x)})` : x} + b
      </Pop>
      <Pop delay={1.3}>
        {minus(y)} = <Value r={product} /> + b
      </Pop>
      <Pop delay={2}>
        b ={" "}
        <Fly id="b" here={here}>
          <Value r={intercept} />
        </Fly>
      </Pop>
    </div>
  );
}

/** A light that walks the run, then the rise, the way the student counted it. */
function Walk({ from, d, size }: { from: Point; d: Draft; size: number }) {
  const { at, unit } = useBoardPixels();
  const k = stepSide(from, d, size);
  const [x, y] = at(...from);
  const [x2, y2] = at(from[0] + k * d.run, from[1] + k * d.rise);
  return (
    <circle className="ss-fx ss-walk" style={timing(0, x2 - x, y2 - y)} cx={x} cy={y} r={unit * 0.4} fill={C.YELLOW} />
  );
}

function Crossing({ from, height }: { from: Point; height: number }) {
  const { at, unit } = useBoardPixels();
  const [x1, y1] = at(...from);
  const [x2, y2] = at(0, height);
  return (
    <g>
      <g className="ss-trace">
        <line x1={x1} y1={y1} x2={x2} y2={y2} pathLength={1} strokeWidth={6} />
      </g>
      <circle className="ss-pulse" cx={x2} cy={y2} r={unit * 0.9} fill="none" strokeWidth={3} />
      <circle className="ss-late" cx={x2} cy={y2} r={unit * 0.32} fill={C.YELLOW} />
      <text
        className="ss-label ss-late"
        x={x2 + (from[0] > 0 ? -1 : 1) * unit * 0.9}
        y={y2}
        fontSize={unit * 0.8}
        textAnchor={from[0] > 0 ? "end" : "start"}
        dominantBaseline="central"
      >
        x = 0
      </text>
    </g>
  );
}

const Box = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="ss-chip">
    <span>{label}</span>
    <strong>{children}</strong>
  </div>
);

/** A number that flies to wherever it's shown next. Where it has already left, a faint copy stays behind. */
function Fly({ id, here = true, children }: { id: string; here?: boolean; children: ReactNode }) {
  if (!here) return <span className="ss-ghost">{children}</span>;
  return (
    <motion.span layoutId={id} className="ss-fly">
      {children}
    </motion.span>
  );
}

const Pop = ({ delay = 0, children }: { delay?: number; children: ReactNode }) => (
  <motion.div
    className="ss-pop"
    initial={{ opacity: 0, scale: 0.4 }}
    animate={{ opacity: 1, scale: 1 }}
    transition={{ delay }}
  >
    {children}
  </motion.div>
);

const Divide = ({ by }: { by: number }) => (
  <motion.span className="ss-divide" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }}>
    ÷ {by}
  </motion.span>
);

/** An exact number: a fraction stacked, a whole number plain. */
function Value({ r, paren = false }: { r: Rat; paren?: boolean }) {
  const wrap = paren && r.n < 0;
  return (
    <span className="ss-value">
      {wrap && "("}
      {r.n < 0 && "−"}
      {r.d === 1 ? (
        Math.abs(r.n)
      ) : (
        <span className="ss-frac">
          <span>{Math.abs(r.n)}</span>
          <span className="ss-bar" />
          <span>{r.d}</span>
        </span>
      )}
      {wrap && ")"}
    </span>
  );
}
