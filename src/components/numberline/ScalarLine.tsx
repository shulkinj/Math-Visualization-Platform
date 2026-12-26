import { Line, Mafs, MovablePoint, Plot, Point, Text, Vector } from "mafs";
import type { ReactNode } from "react";
import { lerp } from "../../core/animation";
import { fmt, inverse, transform, type Op, type Ray } from "../../core/numberline";
import { C } from "../../theme/colors";
import { Scene2D, useStageSize } from "../Stage";
import { fmtMoney, MONEY_NAMES } from "./format";
import { RayLayer } from "./RayLayer";

/** Half the width of the line. With a, b in -4..4 and k in -3..3, every image stays inside. */
export const SPAN = 13;
const ASPECT = 16 / 9;

export interface TestPoint {
  x: number;
  color?: string;
  label?: string;
  /** Leave out to show the point without letting it be dragged. */
  onMove?: (x: number) => void;
}

export interface ScalarLineProps {
  /** The two original numbers. Leave out for a line with only a ray or a test point. */
  a?: number;
  b?: number;
  op?: Op;
  /** The multiplier (or shift) shown right now, so callers can animate it; see useAnimatedK. */
  shownK?: number;
  showTrails?: boolean;
  /** Hide the faint points at the original numbers, and the trails from them. */
  hideOriginals?: boolean;
  testPoint?: TestPoint;
  /** A ray that moves with the same op and shownK. */
  ray?: Ray;
  /** Label the points as two people's balances, at $10 a step. */
  moneyView?: boolean;
  names?: readonly [string, string];
  readOnly?: boolean;
  /**
   * Called with where the ORIGINAL number would be, un-snapped, when a live point is dragged.
   * A point without a handler can't be dragged.
   */
  onMoveA?: (x: number) => void;
  onMoveB?: (x: number) => void;
  /** Caption at the right-hand end. */
  biggerLabel?: string;
  /** Half the width of the line on screen. */
  span?: number;
  /** Height in pixels. By default the line fills the Stage. */
  height?: number;
  /** Extra Mafs elements, drawn on top. */
  children?: ReactNode;
}

/** A thin curved arrow from x0 to x1, bowing above (side 1) or below (side -1) the line. */
export function Trail({ from, to, side }: { from: number; to: number; side: 1 | -1 }) {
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

/** A point on the line, draggable along it when it has a handler. */
function LinePoint({ x, color, onMove }: { x: number; color: string; onMove?: (x: number) => void }) {
  return onMove ? (
    <MovablePoint point={[x, 0]} color={color} constrain={([v]) => [v, 0]} onMove={([v]) => onMove(v)} />
  ) : (
    <Point x={x} y={0} color={color} />
  );
}

/** A number line that two numbers, a ray, or a test point can move along. Everything is SVG. */
export function ScalarLine({
  a,
  b,
  op = "multiply",
  shownK = 1,
  showTrails = false,
  hideOriginals = false,
  testPoint,
  ray,
  moneyView = false,
  names = MONEY_NAMES,
  readOnly = false,
  onMoveA,
  onMoveB,
  biggerLabel = "bigger →",
  span = SPAN,
  height,
  children,
}: ScalarLineProps) {
  const { width } = useStageSize();
  const ticks = Array.from({ length: 2 * span - 1 }, (_, i) => i - (span - 1));
  const minus = (s: string) => s.replace("-", "−");
  const show = (v: number) => (moneyView ? fmtMoney(v) : minus(fmt(v)));

  // Label fewer ticks when they'd run into each other.
  const unit = width / (2 * span);
  const room = moneyView ? 40 : 28;
  const every = [1, 2, 4].find((n) => n * unit >= room) ?? 6;
  /** Words keep their size when the line is narrow, as on a phone, so they need more units between them and it. */
  const off = Math.max(1, 26 / unit);

  const frozen = transform(op, shownK, 1) === undefined; // can't divide by 0
  const place = (x: number) => transform(op, shownK, x) ?? x;
  const undoable = inverse(op, shownK, 1) !== undefined;
  const drag = (handler?: (x: number) => void) =>
    handler && !readOnly && undoable
      ? (x: number) => {
          const original = inverse(op, shownK, x);
          if (original !== undefined && Number.isFinite(original)) handler(original);
        }
      : undefined;

  const pair = a !== undefined && b !== undefined ? { a, b, liveA: place(a), liveB: place(b) } : null;

  const scene = (
    <>
      {/* Number line */}
      <Line.Segment point1={[-(span - 0.4), 0]} point2={[span - 0.6, 0]} color={C.WHITE} weight={2} />
      <Vector tail={[span - 0.7, 0]} tip={[span - 0.1, 0]} color={C.WHITE} weight={2} />
      {ticks.map((i) => {
        const zero = i === 0;
        const h = zero ? 0.32 : 0.16;
        const labelled = i % every === 0;
        return (
          <g key={i}>
            <Line.Segment point1={[i, -h]} point2={[i, h]} color={zero ? C.WHITE : C.GREY} weight={zero ? 3 : 1.5} />
            {labelled && (
              <Text x={i} y={off * (zero ? -0.75 : -0.6)} size={zero ? 17 : 13} color={zero ? C.WHITE : C.GREY}>
                {moneyView ? fmtMoney(i) : String(i).replace("-", "−")}
              </Text>
            )}
          </g>
        );
      })}
      <Text x={span - Math.max(1.6, 34 / unit)} y={off * 0.65} size={14} color={C.GREY}>
        {biggerLabel}
      </Text>

      {ray && <RayLayer ray={ray} op={op} shownK={shownK} span={span} />}

      {pair && (
        <>
          {/* Ghosts at the original numbers, trails to where they went */}
          {!hideOriginals && (
            <>
              <Point x={pair.a} y={0} color={C.BLUE} opacity={0.3} />
              <Point x={pair.b} y={0} color={C.GOLD} opacity={0.3} />
              {showTrails && !frozen && (
                <>
                  <Trail from={pair.a} to={pair.liveA} side={1} />
                  <Trail from={pair.b} to={pair.liveB} side={-1} />
                </>
              )}
            </>
          )}

          {/* Which one is on the left? */}
          <Line.Segment point1={[pair.liveA, 0]} point2={[pair.liveB, 0]} color={C.TEAL} weight={6} opacity={0.8} />

          {/* Live points */}
          <LinePoint x={pair.liveA} color={C.BLUE} onMove={drag(onMoveA)} />
          <LinePoint x={pair.liveB} color={C.GOLD} onMove={drag(onMoveB)} />
          <Text x={pair.liveA} y={off * 0.75} size={17} color={C.BLUE}>
            {moneyView ? `${names[0]} ${show(pair.liveA)}` : show(pair.liveA)}
          </Text>
          <Text x={pair.liveB} y={off * -1.45} size={17} color={C.GOLD}>
            {moneyView ? `${names[1]} ${show(pair.liveB)}` : show(pair.liveB)}
          </Text>
        </>
      )}

      {children}

      {testPoint && (
        <>
          <LinePoint
            x={testPoint.x}
            color={testPoint.color ?? C.YELLOW}
            onMove={readOnly ? undefined : testPoint.onMove}
          />
          <Text x={testPoint.x} y={off * 0.85} size={18} color={testPoint.color ?? C.YELLOW}>
            {testPoint.label ?? show(testPoint.x)}
          </Text>
        </>
      )}
    </>
  );

  if (height === undefined)
    return (
      <Scene2D x={[-span, span]} y={[-span / ASPECT, span / ASPECT]}>
        {scene}
      </Scene2D>
    );
  const half = (span * height) / width;
  return (
    <Mafs
      width={width}
      height={height}
      viewBox={{ x: [-span, span], y: [-half, half], padding: 0 }}
      preserveAspectRatio="contain"
      pan={false}
      zoom={false}
    >
      {scene}
    </Mafs>
  );
}
