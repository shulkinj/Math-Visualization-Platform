import { useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { RelationOverlay, ScalarLine } from "../../components/numberline";
import { Stage } from "../../components/Stage";
import { useTween } from "../../core/animation";
import { defineVisualization } from "../../core/defineVisualization";
import type { VisualizationProps } from "../../core/types";
import { C } from "../../theme/colors";
import { caption, EPS, factorOf, type Op } from "../../core/numberline";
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

const DURATION = 1; // seconds

const PRESETS: Record<Op, number[]> = {
  multiply: [1, -1, 2, -2, 0],
  divide: [1, -1, 2, -2, 0],
  add: [3, -3],
};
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

  // Dragging a live point changes the ORIGINAL number, so it snaps to the values a and b can take.
  const mover = (key: "a" | "b") =>
    isLocked(key) || animating ? undefined : (original: number) => setParam(key, snap(original));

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
        <RelationOverlay a={a} b={b} op={op} shownK={shownK} showLive={!frozen} />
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
      <ScalarLine
        a={a}
        b={b}
        op={op}
        shownK={shownK}
        showTrails={p.showTrails}
        onMoveA={mover("a")}
        onMoveB={mover("b")}
      />
    </Stage>
  );
}

export default defineVisualization({ meta, params, Component: SignFlip });
