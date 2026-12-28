import { useEffect, useId, useState, type CSSProperties, type ReactNode } from "react";
import { clipLine, useBoardPixels } from "../../components/board";
import type { Direction } from "../../core/math";
import { C, MANIM } from "../../theme/colors";
import { FLIGHT } from "./barrage";
import type { Point } from "./board";
import { driftOf, type StormEntry } from "./fleet/events";
import { lookOf, Marker } from "./identity";

/*
 * The look of the battle. Two rules keep it safe:
 * - Anything that only passes by (`ss-fx`) is invisible unless it's animating, so reduced motion and a
 *   finished reveal simply leave it out.
 * - Nothing here may show WHERE on a fired line a vault was hit. Pegs go at the end of the line.
 */

export const SONAR = MANIM.BLUE_B;
export const HIT = MANIM.RED_C;
export const SHIELD = MANIM.TEAL_B;

/** CSS variables for timing (seconds) and travel (pixels). */
export const timing = (at?: number, dx = 0, dy = 0) =>
  ({ ...(at !== undefined && { "--at": `${at}s` }), "--dx": `${dx}px`, "--dy": `${dy}px` }) as CSSProperties;

/**
 * Plays the reveal once, then holds still: turning a layer on and off must not fire everything again.
 * `step` names what is being revealed, or is null when nothing is.
 */
export function useReveal(step: string | null, seconds: number) {
  const [run, setRun] = useState(0);
  const [done, setDone] = useState<string | null>(null);
  const key = step && `${step}-${run}`;
  useEffect(() => {
    if (!key) return;
    const t = setTimeout(() => setDone(key), (seconds + 2.6) * 1000);
    return () => clearTimeout(t);
  }, [key, seconds]);
  const settled = !!key && key === done;
  return {
    /** Changes when the reveal is played again, as a key for the board. */
    run,
    settled,
    again: () => setRun(run + 1),
    root: { className: settled ? "ss ss-settled" : "ss", style: { "--reveal": `${seconds}s` } as CSSProperties },
    /** The lists wait for the board the first time only. */
    panel: run > 0 ? "ss-panel ss-settled" : "ss-panel",
  };
}

export function WatchAgain({ reveal }: { reveal: ReturnType<typeof useReveal> }) {
  return (
    <button className="ss-again" disabled={!reveal.settled} onClick={reveal.again}>
      Watch the battle again
    </button>
  );
}

/** Peg holes at every grid point, like the board game. */
export function Sea({ size }: { size: number }) {
  const { at, unit } = useBoardPixels();
  const id = useId();
  const [x, y] = at(-size - 0.5, size + 0.5);
  const side = (2 * size + 1) * unit;
  return (
    <>
      <defs>
        <pattern id={id} x={x} y={y} width={unit} height={unit} patternUnits="userSpaceOnUse">
          <circle cx={unit / 2} cy={unit / 2} r={unit * 0.13} fill="#110e22" stroke="#5a4f96" strokeWidth={1} />
        </pattern>
      </defs>
      <rect x={x} y={y} width={side} height={side} fill={`url(#${id})`} opacity={0.75} />
    </>
  );
}

/** A warship seen from above. Its base point is the middle. Both guns turn with the aim, one each way. */
export function Warship({ slot, aim }: { slot: number | null; aim?: Direction | null }) {
  const angle = aim ? (-Math.atan2(aim.rise, aim.run) * 180) / Math.PI : 0;
  return (
    <g>
      <path
        className="ss-hull"
        d="M-0.88 -0.2C-0.8 -0.36 -0.5 -0.4 0 -0.4C0.45 -0.4 0.75 -0.22 1 0C0.75 0.22 0.45 0.4 0 0.4C-0.5 0.4 -0.8 0.36 -0.88 0.2z"
      />
      {[-0.6, 0.6].map((x) => (
        <g key={x} transform={`translate(${x} 0)`}>
          <g className="ss-gun" style={{ transform: `rotate(${angle + (x < 0 ? 180 : 0)}deg)` }}>
            <rect x={0} y={-0.055} width={0.42} height={0.11} fill="#d9d3ee" stroke="var(--bg)" strokeWidth={0.03} />
          </g>
          <circle r={0.15} fill="#5d568a" stroke="var(--bg)" strokeWidth={0.04} />
        </g>
      ))}
      <Marker slot={slot} r={0.35} />
    </g>
  );
}

const ends = (from: Point, d: Direction, size: number) =>
  clipLine(from, d, size).filter(([x, y]) => Math.hypot(x - from[0], y - from[1]) > 0.01);

/** One shot: a flash at the ship, a shell each way along the line, and a splash where each leaves the board. */
export function Salvo({
  from,
  d,
  size,
  slot,
  at: start,
}: {
  from: Point;
  d: Direction;
  size: number;
  slot: number | null;
  at: number;
}) {
  const { at, unit } = useBoardPixels();
  const [x, y] = at(...from);
  const { color } = lookOf(slot);
  return (
    <g>
      <circle className="ss-fx ss-flash" style={timing(start)} cx={x} cy={y} r={unit * 1.3} fill="#fff0bd" />
      {ends(from, d, size).map(([ex, ey], i) => {
        const [x2, y2] = at(ex, ey);
        return (
          <g key={i}>
            <line
              className="ss-trail"
              style={timing(start)}
              pathLength={1}
              x1={x}
              y1={y}
              x2={x2}
              y2={y2}
              stroke={color}
              strokeWidth={4}
            />
            <g className="ss-fx ss-shell" style={{ ...timing(start, x2 - x, y2 - y), animationDuration: `${FLIGHT}s` }}>
              <circle cx={x} cy={y} r={unit * 0.42} fill={color} opacity={0.45} />
              <circle cx={x} cy={y} r={unit * 0.2} fill="var(--fg)" />
            </g>
            <Rings x={x2} y={y2} r={unit * 0.9} at={start + FLIGHT} color="#cdf1fa" />
          </g>
        );
      })}
    </g>
  );
}

/** Ripples spreading out from a pixel position. */
export function Rings({
  x,
  y,
  r,
  at: start,
  color,
  count = 2,
}: {
  x: number;
  y: number;
  r: number;
  at?: number;
  color: string;
  count?: number;
}) {
  return Array.from({ length: count }, (_, i) => (
    <circle
      key={i}
      className="ss-fx ss-ring"
      style={{ ...timing(start), "--extra": `${i * 0.22}s` } as CSSProperties}
      cx={x}
      cy={y}
      r={r}
      fill="none"
      stroke={color}
      strokeWidth={3}
    />
  ));
}

/** A burst of sparks at a grid point. Only for spots the viewer may know about. */
export function Burst({ at: p, when, color = HIT }: { at: Point; when?: number; color?: string }) {
  const { at, unit } = useBoardPixels();
  const [x, y] = at(...p);
  return (
    <g>
      <circle className="ss-fx ss-flash" style={timing(when)} cx={x} cy={y} r={unit * 1.1} fill="#fff0bd" />
      {Array.from({ length: 10 }, (_, i) => {
        const a = (i * Math.PI) / 5 + 0.2;
        const far = unit * (i % 2 ? 1.9 : 1.3);
        return (
          <circle
            key={i}
            className="ss-fx ss-spark"
            style={timing(when, far * Math.cos(a), far * Math.sin(a))}
            cx={x}
            cy={y}
            r={unit * 0.17}
            fill={i % 2 ? C.YELLOW : color}
          />
        );
      })}
      <Rings x={x} y={y} r={unit * 1.4} at={when} color={color} />
    </g>
  );
}

/** Coins flying from one spot to another. */
export function CoinsFly({ from, to, count }: { from: readonly [number, number]; to: Point; count: number }) {
  const { at, unit } = useBoardPixels();
  const [x, y] = at(...from);
  const [x2, y2] = at(...to);
  return Array.from({ length: Math.min(6, count) }, (_, i) => (
    <circle
      key={i}
      className="ss-fx ss-coin"
      style={{ ...timing(undefined, x2 - x, y2 - y), "--extra": `${0.5 + i * 0.16}s` } as CSSProperties}
      cx={x}
      cy={y}
      r={unit * 0.27}
      fill={C.YELLOW}
      stroke="var(--bg)"
      strokeWidth={1.5}
    />
  ));
}

/** The board game's pegs: red with the number of hits, or white for a miss. */
export function Peg({
  at: p,
  hits,
  when,
  small = false,
}: {
  at: [number, number];
  hits: number;
  when?: number;
  small?: boolean;
}) {
  const { at, unit } = useBoardPixels();
  const [x, y] = at(...p);
  const r = Math.max(small ? 8 : 11, unit * (small ? 0.34 : 0.5));
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={when === undefined ? undefined : "ss-popin"} style={timing(when)}>
        <circle r={r} fill={hits ? MANIM.RED_E : "var(--fg)"} stroke="var(--bg)" strokeWidth={2} />
        <circle cx={-r * 0.3} cy={-r * 0.4} r={r * 0.22} fill="var(--fg)" opacity={0.6} />
        <text
          className={hits ? "ss-peg-hit" : "ss-two"}
          fontSize={r * 1.3}
          textAnchor="middle"
          dominantBaseline="central"
        >
          {hits}
        </text>
      </g>
      {when !== undefined && hits > 0 && <Rings x={0} y={0} r={r * 2.6} at={when} color={HIT} count={3} />}
    </g>
  );
}

/** Sonar pulses running out along a line, both ways. */
export function Pings({ from, d, size, at: start }: { from: Point; d: Direction; size: number; at: number }) {
  const { at, unit } = useBoardPixels();
  const [x, y] = at(...from);
  return (
    <g>
      <Rings x={x} y={y} r={unit * 2} at={start} color={SONAR} count={3} />
      {ends(from, d, size).flatMap(([ex, ey], i) =>
        [0.2, 0.45, 0.7, 0.95].map((t) => {
          const [px, py] = at(from[0] + (ex - from[0]) * t, from[1] + (ey - from[1]) * t);
          return <Rings key={`${i}-${t}`} x={px} y={py} r={unit * 0.9} at={start + t} color={SONAR} count={1} />;
        }),
      )}
    </g>
  );
}

/** Crosshairs closing in on both ends of a chosen line. */
export function Crosshairs({ from, d, size, color }: { from: Point; d: Direction; size: number; color: string }) {
  const { at, unit } = useBoardPixels();
  const r = unit * 0.5;
  return ends(from, d, size).map(([ex, ey], i) => {
    const [x, y] = at(ex, ey);
    return (
      <g key={i} transform={`translate(${x} ${y})`}>
        <g className="ss-reticle" stroke={color} strokeWidth={2.5} fill="none">
          <circle r={r} />
          {[0, 90, 180, 270].map((a) => (
            <line key={a} x1={r * 0.55} x2={r * 1.45} y1={0} y2={0} transform={`rotate(${a})`} />
          ))}
        </g>
      </g>
    );
  });
}

/** Moves whatever is inside it the way a storm does: a flip across the storm's mirror line, or a slide. */
export function Bend({ storm, when, children }: { storm: StormEntry; when: number; children: ReactNode }) {
  const { at, unit } = useBoardPixels();
  const [x, y] = at(0, 0);
  const [dx, dy] = driftOf(storm) ?? [0, 0];
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={`ss-fx ss-bend ss-bend-${storm[1]}`} style={timing(when, dx * unit, -dy * unit)}>
        <g transform={`translate(${-x} ${-y})`}>{children}</g>
      </g>
    </g>
  );
}

/** Big words across the board for a moment. */
export function Banner({ children, when, hold = false }: { children: ReactNode; when?: number; hold?: boolean }) {
  const { at, unit } = useBoardPixels();
  const [x, y] = at(0, 0);
  return (
    <g transform={`translate(${x} ${y})`}>
      <text
        className={hold ? "ss-banner ss-stamp" : "ss-fx ss-banner ss-shout"}
        style={timing(when)}
        fontSize={unit * 2.3}
        textAnchor="middle"
        dominantBaseline="central"
      >
        {children}
      </text>
    </g>
  );
}

/** A sweeping radar with every captain on it. They light up as they lock in. */
export function Radar({ crews }: { crews: { id: string; slot: number | null; done: boolean }[] }) {
  return (
    <svg className="ss-radar" viewBox="-1.08 -1.08 2.16 2.16" aria-hidden="true">
      <circle r={1.04} fill="#1c1838" stroke={MANIM.TEAL_E} strokeWidth={0.03} />
      <g fill="none" stroke={MANIM.TEAL_E} strokeWidth={0.012} opacity={0.7}>
        <circle r={0.35} />
        <circle r={0.7} />
        <path d="M-1 0H1M0 -1V1" />
      </g>
      <g className="ss-sweep">
        <path d="M0 0L1 0A1 1 0 0 0 0.766 -0.643z" fill={MANIM.TEAL_C} opacity={0.2} />
        <path d="M0 0L1 0A1 1 0 0 0 0.94 -0.342z" fill={MANIM.TEAL_C} opacity={0.3} />
        <path d="M0 0H1" stroke={MANIM.TEAL_B} strokeWidth={0.03} />
      </g>
      {crews.map((c, i) => {
        const a = (i / crews.length) * 2 * Math.PI - Math.PI / 2;
        return (
          <g key={c.id} transform={`translate(${0.7 * Math.cos(a)} ${0.7 * Math.sin(a)})`}>
            {c.done && <circle className="ss-popin" r={0.22} fill="none" stroke={C.GREEN} strokeWidth={0.045} />}
            <g opacity={c.done ? 1 : 0.35}>
              <Marker slot={c.slot} r={0.13} />
            </g>
          </g>
        );
      })}
    </svg>
  );
}
