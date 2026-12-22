import { useRef, useState } from "react";
import {
  boundsOf,
  keyOf,
  linksOf,
  neighborOf,
  type Bubble,
  type Direction,
  type Dot,
  type Figure,
} from "../../core/patterns";
import { C, MANIM } from "../../theme/colors";
import { FIGURE_PAD, hexOf } from "./kinds";
import "./dots.css";

const ARROWS: Record<string, Direction> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
};

/** A press that moves less than this many pixels is a tap, not a lasso. */
const TAP_SLOP = 7;
/** A tap picks the nearest dot within this many pixels, so a dot is a 44px target wherever there's room. */
const HIT_RADIUS = 22;

const NO_KEYS: ReadonlySet<string> = new Set();

/** What a student can do with a figure. Leave it out for a read-only picture. */
export interface FigureTools {
  selection: ReadonlySet<string>;
  onToggle: (key: string) => void;
  onLasso: (keys: string[]) => void;
  onDeselect: () => void;
  onCircle: () => void;
  onDelete: () => void;
  /** Spoken name of a dot. `kinds` are the colors of the groups it's in; `col` and `row` start at 1. */
  dotLabel: (col: number, row: number, kinds: string[]) => string;
}

export interface DotFigureProps {
  figure: Figure;
  bubbles: readonly Bubble[];
  /** Pixels between dots. */
  spacing: number;
  label: string;
  tools?: FigureTools;
}

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** One figure: dots, the groups circled around them, and (with `tools`) ways to select dots. */
export function DotFigure({ figure, bubbles, spacing: s, label, tools }: DotFigureProps) {
  const b = boundsOf(figure);
  const width = (b.cols + 2 * FIGURE_PAD) * s;
  const height = (b.rows + 2 * FIGURE_PAD) * s;
  const at = (d: Dot) => ({
    x: (d.col - b.col + 0.5 + FIGURE_PAD) * s,
    y: (d.row - b.row + 0.5 + FIGURE_PAD) * s,
  });

  const [focused, setFocused] = useState(() => keyOf(figure[0] ?? { col: 0, row: 0 }));
  const [box, setBox] = useState<Box | null>(null);
  const press = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const nodes = useRef(new Map<string, SVGGElement>());
  const selection = tools?.selection ?? NO_KEYS;
  // Exactly one dot can be tabbed to, even if the figure changed since it was focused.
  const tabStop = figure.some((d) => keyOf(d) === focused) ? focused : figure[0] && keyOf(figure[0]);

  const focus = (d: Dot) => {
    setFocused(keyOf(d));
    nodes.current.get(keyOf(d))?.focus();
  };
  const point = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * width) / r.width, y: ((e.clientY - r.top) * height) / r.height };
  };

  const tap = (x: number, y: number) => {
    let best: Dot | null = null;
    let bestDistance = Math.max(HIT_RADIUS, 0.7 * s);
    for (const d of figure) {
      const c = at(d);
      const distance = Math.hypot(c.x - x, c.y - y);
      if (distance <= bestDistance) [best, bestDistance] = [d, distance];
    }
    if (!best) return tools?.onDeselect();
    focus(best);
    tools?.onToggle(keyOf(best));
  };

  const onDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!e.isPrimary || e.button !== 0) return;
    e.preventDefault(); // focus is set by hand, on the nearest dot
    e.currentTarget.setPointerCapture(e.pointerId);
    press.current = { id: e.pointerId, ...point(e), moved: false };
  };
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const from = press.current;
    if (!from || from.id !== e.pointerId) return;
    const { x, y } = point(e);
    if (Math.hypot(x - from.x, y - from.y) > TAP_SLOP) from.moved = true;
    if (from.moved)
      setBox({ x0: Math.min(from.x, x), y0: Math.min(from.y, y), x1: Math.max(from.x, x), y1: Math.max(from.y, y) });
  };
  const onUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const from = press.current;
    if (!from || from.id !== e.pointerId) return;
    const { x, y } = point(e);
    press.current = null;
    setBox(null);
    if (!from.moved) return tap(from.x, from.y);
    const inside = figure.filter((d) => {
      const c = at(d);
      return (
        c.x >= Math.min(from.x, x) &&
        c.x <= Math.max(from.x, x) &&
        c.y >= Math.min(from.y, y) &&
        c.y <= Math.max(from.y, y)
      );
    });
    if (inside.length === 0) return;
    focus(inside[0]);
    tools?.onLasso(inside.map(keyOf));
  };
  const onCancel = () => {
    press.current = null;
    setBox(null);
  };

  const onKey = (e: React.KeyboardEvent, d: Dot) => {
    if (!tools || e.metaKey || e.ctrlKey || e.altKey) return;
    if (ARROWS[e.key]) {
      const next = neighborOf(figure, d, ARROWS[e.key]);
      if (next) focus(next);
    } else if (e.key === " ") tools.onToggle(keyOf(d));
    else if (e.key === "Enter") tools.onCircle();
    else if (e.key === "Escape") tools.onDeselect();
    else if (e.key === "Delete" || e.key === "Backspace") tools.onDelete();
    else return;
    e.preventDefault();
  };

  return (
    <svg
      className={`dots-figure${tools ? " interactive" : ""}`}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role={tools ? "group" : "img"}
      aria-label={label}
      onPointerDown={tools && onDown}
      onPointerMove={tools && onMove}
      onPointerUp={tools && onUp}
      onPointerCancel={tools && onCancel}
    >
      {bubbles.map((bubble) => (
        <Blob key={bubble.id} dots={bubble.dots} color={hexOf(bubble.kind)} at={at} spacing={s} />
      ))}
      {figure.map((d) => {
        const key = keyOf(d);
        const { x, y } = at(d);
        const kinds = bubbles.filter((g) => g.dots.some((o) => keyOf(o) === key)).map((g) => g.kind);
        const color = kinds.length ? hexOf(kinds[kinds.length - 1]) : null;
        const shape = (
          <>
            <circle className="dots-focus" cx={x} cy={y} r={0.44 * s} />
            {selection.has(key) && <circle cx={x} cy={y} r={0.32 * s} fill="none" stroke={C.YELLOW} strokeWidth={3} />}
            <circle
              cx={x}
              cy={y}
              r={0.18 * s}
              fill={color ?? C.BG}
              stroke={color ? C.WHITE : MANIM.GREY_B}
              strokeWidth={color ? (kinds.length > 1 ? 3 : 1) : 2}
              // A dot in two groups gets a broken outline.
              strokeDasharray={kinds.length > 1 ? "4 3" : undefined}
            />
          </>
        );
        if (!tools) return <g key={key}>{shape}</g>;
        return (
          <g
            key={key}
            ref={(el) => {
              if (el) nodes.current.set(key, el);
              else nodes.current.delete(key);
            }}
            className="dots-dot"
            role="checkbox"
            aria-checked={selection.has(key)}
            aria-label={tools.dotLabel(d.col - b.col + 1, d.row - b.row + 1, kinds)}
            tabIndex={key === tabStop ? 0 : -1}
            onFocus={() => setFocused(key)}
            onKeyDown={(e) => onKey(e, d)}
          >
            {shape}
          </g>
        );
      })}
      {box && (
        <rect
          className="dots-lasso"
          x={box.x0}
          y={box.y0}
          width={box.x1 - box.x0}
          height={box.y1 - box.y0}
          stroke={C.YELLOW}
          fill={C.YELLOW}
        />
      )}
    </svg>
  );
}

/** A soft rounded shape around a group. Faraway pieces are tied together with a thin line. */
function Blob({
  dots,
  color,
  at,
  spacing: s,
}: {
  dots: Figure;
  color: string;
  at: (d: Dot) => { x: number; y: number };
  spacing: number;
}) {
  const { near, bridges } = linksOf(dots);
  const link = (pairs: [Dot, Dot][], width: number) =>
    pairs.map(([p, q]) => {
      const a = at(p);
      const b = at(q);
      return <line key={`${keyOf(p)}-${keyOf(q)}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeWidth={width} />;
    });
  // The whole group is see-through as one, so overlapping circles and lines don't show.
  return (
    <g className="dots-blob" stroke={color} fill={color} strokeLinecap="round" aria-hidden>
      {link(bridges, 0.14 * s)}
      {link(near, 0.8 * s)}
      {dots.map((d) => (
        <circle key={keyOf(d)} cx={at(d).x} cy={at(d).y} r={0.4 * s} stroke="none" />
      ))}
    </g>
  );
}
