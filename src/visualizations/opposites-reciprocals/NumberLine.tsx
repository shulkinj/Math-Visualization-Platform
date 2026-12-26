import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import { useReducedMotion } from "motion/react";
import { useStageSize } from "../../components/Stage";
import { useTween } from "../../core/animation";
import { C } from "../../theme/colors";
import { numText, type Num } from "./logic";

const WIDE = 1000;
/** On an upright phone the drawing covers less, so everything in it is bigger. */
const UPRIGHT = 620;
export const useSceneWidth = () => (useStageSize().tall ? UPRIGHT : WIDE);
export const VB_H = 400;
/** Height of the line itself in the drawing. */
export const LINE_Y = 205;
const PAD = 20;

export const POS = C.BLUE;
export const NEG = C.RED;
export const HOME = C.GREEN;
export const signColor = (v: number) => (v < 0 ? NEG : POS);

/** Number → x position in the drawing. */
const ScaleContext = createContext<(v: number) => number>((v) => v);
export const useScale = () => useContext(ScaleContext);

interface Props {
  /** The part of the line to show; glides when it changes. */
  range: [number, number];
  home: 0 | 1 | null;
  /** Small ticks every 1/d. */
  d?: number;
  label: string;
  onPick?: (v: number) => void;
  /** The strip of the drawing to show, as [top, height]. */
  view?: [number, number];
  children?: ReactNode;
}

export function NumberLine({ range, home, d = 1, label, onPick, view = [0, VB_H], children }: Props) {
  const [lo, loTo, loSet] = useTween(range[0], { duration: 0.8 });
  const [hi, hiTo, hiSet] = useTween(range[1], { duration: 0.8 });
  const reduced = useReducedMotion();
  const [r0, r1] = range;
  useEffect(() => {
    if (reduced) {
      loSet(r0);
      hiSet(r1);
    } else {
      loTo(r0);
      hiTo(r1);
    }
  }, [r0, r1, reduced, loTo, hiTo, loSet, hiSet]);

  const width = useSceneWidth();
  const svg = useRef<SVGSVGElement>(null);
  const unit = (width - 2 * PAD) / (hi - lo);
  const X = (v: number) => PAD + (v - lo) * unit;

  const pick = (e: React.PointerEvent) => {
    const m = svg.current?.getScreenCTM();
    if (!onPick || !m) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    onPick(lo + (p.x - PAD) / unit);
  };

  // Label every whole number, or every 2nd, 5th… when they'd crowd each other.
  const every = [1, 2, 5, 10].find((k) => k * unit >= 34) ?? 20;
  const wholes: number[] = [];
  for (let v = Math.ceil(lo); v <= hi; v++) wholes.push(v);
  const small: number[] = [];
  if (d > 1 && unit / d >= 7) for (let k = Math.ceil(lo * d); k <= hi * d; k++) if (k % d !== 0) small.push(k / d);

  return (
    <svg
      ref={svg}
      className={`wb-scene${onPick ? " wb-pickable" : ""}`}
      viewBox={`0 ${view[0]} ${width} ${view[1]}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={label}
      onPointerDown={(e) => {
        if (!onPick) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        pick(e);
      }}
      onPointerMove={(e) => e.buttons === 1 && pick(e)}
    >
      <line x1={4} x2={width - 4} y1={LINE_Y} y2={LINE_Y} stroke={C.WHITE} strokeWidth={2.5} />
      {[4, width - 4].map((x, i) => (
        <path
          key={i}
          d={`M ${x + (i ? -11 : 11)} ${LINE_Y - 7} L ${x} ${LINE_Y} l ${i ? -11 : 11} 7`}
          fill="none"
          stroke={C.WHITE}
          strokeWidth={2.5}
        />
      ))}
      {small.map((v) => (
        <line key={v} x1={X(v)} x2={X(v)} y1={LINE_Y - 5} y2={LINE_Y + 5} stroke={C.GREY} strokeWidth={1.5} />
      ))}
      {wholes.map((v) => (
        <g key={v}>
          <line x1={X(v)} x2={X(v)} y1={LINE_Y - 9} y2={LINE_Y + 9} stroke={C.WHITE} strokeWidth={2} />
          {(v % every === 0 || v === home) && (
            <text
              x={X(v)}
              y={LINE_Y + 34}
              textAnchor="middle"
              fontSize={24}
              fill={v === home ? HOME : C.WHITE}
              fillOpacity={v === home ? 1 : 0.75}
            >
              {numText({ n: v, d: 1 })}
            </text>
          )}
        </g>
      ))}
      {home !== null && (
        <g>
          <circle cx={X(home)} cy={LINE_Y} r={13} fill="none" stroke={HOME} strokeWidth={3} />
          <text x={X(home)} y={LINE_Y + 58} textAnchor="middle" fontSize={20} fill={HOME}>
            home
          </text>
        </g>
      )}
      <ScaleContext.Provider value={X}>{children}</ScaleContext.Provider>
    </svg>
  );
}

export function Dot({ v, lift = 0, color, faint }: { v: number; lift?: number; color: string; faint?: boolean }) {
  const X = useScale();
  return (
    <circle
      cx={X(v)}
      cy={LINE_Y - lift}
      r={faint ? 6 : 9}
      fill={faint ? C.BG : color}
      fillOpacity={faint ? 0.6 : 1}
      stroke={color}
      strokeOpacity={faint ? 0.6 : 1}
      strokeWidth={2}
    />
  );
}

/** A small stacked fraction drawn in the scene, centred on (v, y). */
export function Tag({ num, y, color, opacity = 1 }: { num: Num; y: number; color: string; opacity?: number }) {
  const X = useScale();
  const whole = num.d === 1;
  const sign = num.n < 0 ? "−" : "";
  return (
    <g
      transform={`translate(${X(num.n / num.d)},${y})`}
      fill={color}
      opacity={opacity}
      textAnchor="middle"
      fontSize={25}
    >
      {whole ? (
        <text y={8}>{numText(num)}</text>
      ) : (
        <>
          {sign && (
            <text x={-20} y={9}>
              {sign}
            </text>
          )}
          <text y={-4}>{Math.abs(num.n)}</text>
          <line x1={-9} x2={9} y1={2} y2={2} stroke={color} strokeWidth={2} />
          <text y={24}>{num.d}</text>
        </>
      )}
    </g>
  );
}

/** Height of a hop or arc at fraction f along it. */
const bow = (f: number) => 4 * f * (1 - f);

/** An arc from one number to another, drawn up to `progress`. */
export function Arc({
  from,
  to,
  height,
  progress = 1,
  color,
  opacity = 1,
  width = 3.5,
  arrow = true,
}: {
  from: number;
  to: number;
  height: number;
  progress?: number;
  color: string;
  opacity?: number;
  width?: number;
  arrow?: boolean;
}) {
  const X = useScale();
  if (progress <= 0) return null;
  const at = (f: number) => [X(from + (to - from) * f), LINE_Y - 12 - height * bow(f)] as const;
  const n = 24;
  const pts = Array.from({ length: n + 1 }, (_, i) => at((i / n) * progress));
  const [tx, ty] = pts[n];
  // Aim the head along the last stretch of the arc.
  const [bx, by] = at(Math.max(0, progress - 0.08));
  const angle = (Math.atan2(ty - by, tx - bx) * 180) / Math.PI;
  return (
    <g opacity={opacity} pointerEvents="none">
      <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke={color} strokeWidth={width} />
      {arrow && progress > 0.1 && (
        <path
          d="M -11 -6 L 0 0 L -11 6"
          fill="none"
          stroke={color}
          strokeWidth={width}
          transform={`translate(${tx},${ty}) rotate(${angle})`}
        />
      )}
    </g>
  );
}

/** `count` equal hops of `size` from `from`; `progress` counts hops, e.g. 2.5 is halfway through the third. */
export function Hops({
  from,
  size,
  count,
  progress,
  color,
  opacity,
}: {
  from: number;
  size: number;
  count: number;
  progress: number;
  color: string;
  opacity?: number;
}) {
  return (
    <>
      {Array.from({ length: Math.min(count, Math.ceil(progress)) }, (_, i) => (
        <Arc
          key={i}
          from={from + i * size}
          to={from + (i + 1) * size}
          height={34}
          progress={Math.min(1, progress - i)}
          color={color}
          opacity={opacity}
          width={3}
        />
      ))}
    </>
  );
}
/** Where a traveller doing those hops is: its value and its height above the line. */
export const hopper = (from: number, size: number, progress: number) => {
  const f = progress % 1;
  return { v: from + size * progress, lift: f === 0 ? 0 : 34 * bow(f) + 12 };
};
export const arcLift = (height: number, f: number) => (f <= 0 || f >= 1 ? 0 : height * bow(f) + 12);
