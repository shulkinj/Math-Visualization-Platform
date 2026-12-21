import { Line, MovablePoint, Plot, Point, Text, Vector } from "mafs";
import { useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Scene2D, Stage } from "../../components/Stage";
import { Tex } from "../../components/Tex";
import { lerp, useTween } from "../../core/animation";
import { defineVisualization } from "../../core/defineVisualization";
import type { VisualizationProps } from "../../core/types";
import { C } from "../../theme/colors";
import { applyFactor, caption, EPS, factorOf, fmt, inverse, relation, transform, type Op } from "./logic";
import meta from "./meta";

const OPS = ["multiply", "divide", "add"] as const;

const params = {
  a: { type: "number", label: "a", tex: `\\color{${C.BLUE}}{a}`, default: -2, min: -4, max: 4, step: 0.5 },
  b: { type: "number", label: "b", tex: `\\color{${C.GOLD}}{b}`, default: 3, min: -4, max: 4, step: 0.5 },
  k: { type: "number", label: "k", tex: "k", default: 1, min: -3, max: 3, step: 0.1 },
  op: {
    type: "select",
    label: "Operation",
    default: "multiply",
    options: OPS,
    optionLabels: { multiply: "Multiply by k", divide: "Divide by k", add: "Add k" },
  },
  showWhy: { type: "boolean", label: "Explain what's happening", default: true },
  showTrails: { type: "boolean", label: "Show where each number moves from", default: true },
} as const;

type Props = VisualizationProps<typeof params>;

const X_RANGE: [number, number] = [-13, 13];
const Y_RANGE: [number, number] = [-7.3125, 7.3125]; // 26 units wide at 16:9
const TICKS = Array.from({ length: 25 }, (_, i) => i - 12);
const DURATION = 1; // seconds

const PRESETS: Record<Op, number[]> = {
  multiply: [1, -1, 2, -2, 0],
  divide: [1, -1, 2, -2, 0],
  add: [3, -3],
};
const OP_TEX: Record<Op, string> = { multiply: "\\times", divide: "\\div", add: "+" };
const presetLabel = (op: Op, k: number) =>
  `${op === "multiply" ? "×" : op === "divide" ? "÷" : k < 0 ? "−" : "+"}${op === "add" ? Math.abs(k) : String(k).replace("-", "−")}`;

const inRange = (v: unknown, min: number, max: number): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
const snap = (v: number) => Math.min(4, Math.max(-4, Math.round(v * 2) / 2));

/** Returns `value` when it's valid, otherwise the last valid value seen, so a bad param never crashes the scene. */
function useLastValid<T>(value: T, valid: boolean): T {
  const [last, setLast] = useState(value);
  if (valid && !Object.is(last, value)) setLast(value);
  return valid ? value : last;
}

/** A thin curved arrow from x0 to x1, bowing above (side 1) or below (side -1) the line. */
function Trail({ from, to, side }: { from: number; to: number; side: 1 | -1 }) {
  if (Math.abs(to - from) < 0.05) return null;
  const h = side * Math.min(1.4, 0.35 + Math.abs(to - from) * 0.12);
  const xy = (t: number): [number, number] => [lerp(from, to, t), h * 4 * t * (1 - t)];
  return (
    <>
      <Plot.Parametric xy={xy} domain={[0, 1]} color={C.GREY} weight={1.5} />
      <Vector tail={xy(0.93)} tip={xy(1)} color={C.GREY} weight={1.5} />
    </>
  );
}

function SignFlip({ params: p, setParam, isLocked }: Props) {
  const a = useLastValid(p.a, inRange(p.a, -4, 4));
  const b = useLastValid(p.b, inRange(p.b, -4, 4));
  const k = useLastValid(p.k, inRange(p.k, -3, 3));
  const op = useLastValid<Op>(p.op, (OPS as readonly string[]).includes(p.op));

  // ---- Preset animation: tween the factor that actually moves the line ----
  const reduceMotion = useReducedMotion();
  const [factor, animateTo, setFactor] = useTween(0, { duration: DURATION });
  const [animating, setAnimating] = useState(false);
  const anim = useRef<{ fromK: number; op: Op; timer: number } | null>(null);

  const stopAnimation = () => {
    if (anim.current) window.clearTimeout(anim.current.timer);
    anim.current = null;
    setAnimating(false);
  };

  const runPreset = (target: number) => {
    const f0 = factorOf(op, k);
    const f1 = factorOf(op, target);
    stopAnimation();
    // Jump when motion is reduced, or when there's no factor to glide from or to (dividing by 0).
    if (reduceMotion || f0 === undefined || f1 === undefined || Math.abs(target - k) < EPS) {
      setParam("k", target);
      return;
    }
    setFactor(f0);
    animateTo(f1);
    setAnimating(true);
    const timer = window.setTimeout(
      () => {
        anim.current = null;
        setAnimating(false);
        setParam("k", target);
      },
      DURATION * 1000 + 50,
    );
    anim.current = { fromK: k, op, timer };
  };

  // A slider drag (or operation change) mid-animation wins: drop the animation.
  useEffect(() => {
    const cur = anim.current;
    if (cur && (cur.fromK !== k || cur.op !== op)) {
      window.clearTimeout(cur.timer);
      anim.current = null;
      setAnimating(false);
    }
  }, [k, op]);
  useEffect(() => () => window.clearTimeout(anim.current?.timer), []);

  // ---- Where everything is ----
  const shownK = animating ? (op === "divide" ? 1 / factor : factor) : k;
  const frozen = !animating && op === "divide" && Math.abs(k) < EPS; // can't divide by 0
  const place = (x: number) => (animating ? applyFactor(op, factor, x) : transform(op, k, x));
  const liveA = frozen ? a : (place(a) ?? a);
  const liveB = frozen ? b : (place(b) ?? b);

  const original = relation(a, b);
  const live = relation(liveA, liveB);
  const flipped = live !== original;

  // Dragging a live point changes the ORIGINAL number, so undo the operation and snap.
  const canDrag = (key: "a" | "b") => !isLocked(key) && !animating && inverse(op, k, 1) !== undefined;
  const dragTo = (key: "a" | "b", x: number) => {
    const orig = inverse(op, k, x);
    if (orig !== undefined && Number.isFinite(orig)) setParam(key, snap(orig));
  };

  const colored = (color: string, n: number) => `\\color{${color}}{${fmt(n)}}`;
  const opTex = `${OP_TEX[op]} ${shownK < 0 ? `\\left(${fmt(shownK)}\\right)` : fmt(shownK)}`;

  const overlay = (
    <>
      <div
        style={{
          position: "absolute",
          top: 16,
          left: 20,
          maxWidth: "46%",
          background: "rgba(0,0,0,0.75)",
          padding: "6px 12px",
          borderRadius: 6,
        }}
      >
        <div style={{ fontSize: "1.45em" }}>
          <Tex>{`${colored(C.BLUE, a)} ${original} ${colored(C.GOLD, b)}`}</Tex>
        </div>
        {!frozen && (
          <>
            <div className="hint" style={{ margin: "0.1em 0 0.1em 0.6em" }}>
              <Tex>{`\\downarrow \\; ${opTex}`}</Tex>
            </div>
            <div style={{ fontSize: "1.45em" }}>
              <Tex>{`${colored(C.BLUE, liveA)} ${flipped ? `\\mathrel{\\color{${C.YELLOW}}{${live}}}` : live} ${colored(C.GOLD, liveB)}`}</Tex>
            </div>
          </>
        )}
        {p.showWhy && <p style={{ margin: "0.3em 0 0.2em", lineHeight: 1.4 }}>{caption(op, shownK)}</p>}
      </div>
      {!isLocked("k") && (
        <div className="row" style={{ position: "absolute", bottom: 16, left: 20, flexWrap: "wrap" }}>
          {PRESETS[op].map((target) => (
            <button
              key={target}
              className={!animating && Math.abs(k - target) < EPS ? "primary" : undefined}
              onClick={() => runPreset(target)}
            >
              {presetLabel(op, target)}
            </button>
          ))}
        </div>
      )}
    </>
  );

  return (
    <Stage overlay={overlay}>
      <Scene2D x={X_RANGE} y={Y_RANGE}>
        {/* Number line */}
        <Line.Segment point1={[-12.6, 0]} point2={[12.4, 0]} color={C.WHITE} weight={2} />
        <Vector tail={[12.3, 0]} tip={[12.9, 0]} color={C.WHITE} weight={2} />
        {TICKS.map((i) => {
          const zero = i === 0;
          const h = zero ? 0.32 : 0.16;
          return (
            <g key={i}>
              <Line.Segment point1={[i, -h]} point2={[i, h]} color={zero ? C.WHITE : C.GREY} weight={zero ? 3 : 1.5} />
              <Text x={i} y={zero ? -0.75 : -0.6} size={zero ? 17 : 13} color={zero ? C.WHITE : C.GREY}>
                {String(i).replace("-", "−")}
              </Text>
            </g>
          );
        })}
        <Text x={11.4} y={0.65} size={14} color={C.GREY}>
          bigger →
        </Text>

        {/* Ghosts at the original numbers, trails to where they went */}
        <Point x={a} y={0} color={C.BLUE} opacity={0.3} />
        <Point x={b} y={0} color={C.GOLD} opacity={0.3} />
        {p.showTrails && !frozen && (
          <>
            <Trail from={a} to={liveA} side={1} />
            <Trail from={b} to={liveB} side={-1} />
          </>
        )}

        {/* Which one is on the left? */}
        <Line.Segment point1={[liveA, 0]} point2={[liveB, 0]} color={C.TEAL} weight={6} opacity={0.8} />

        {/* Live points */}
        {canDrag("a") ? (
          <MovablePoint
            point={[liveA, 0]}
            color={C.BLUE}
            constrain={([x]) => [x, 0]}
            onMove={([x]) => dragTo("a", x)}
          />
        ) : (
          <Point x={liveA} y={0} color={C.BLUE} />
        )}
        {canDrag("b") ? (
          <MovablePoint
            point={[liveB, 0]}
            color={C.GOLD}
            constrain={([x]) => [x, 0]}
            onMove={([x]) => dragTo("b", x)}
          />
        ) : (
          <Point x={liveB} y={0} color={C.GOLD} />
        )}
        <Text x={liveA} y={0.75} size={17} color={C.BLUE}>
          {fmt(liveA).replace("-", "−")}
        </Text>
        <Text x={liveB} y={-1.45} size={17} color={C.GOLD}>
          {fmt(liveB).replace("-", "−")}
        </Text>
      </Scene2D>
    </Stage>
  );
}

export default defineVisualization({ meta, params, Component: SignFlip });
