import { useRef, useState } from "react";
import { dot, GRID_SIZE, keyOf, sameDot, type Dot, type Figure } from "../../core/patterns";
import { C } from "../../theme/colors";
import "./dots.css";

export interface DotGridProps {
  value: Figure;
  onChange: (dots: Figure) => void;
  label: string;
  /** Spoken name of a spot; `col` and `row` start at 1. */
  spotLabel: (col: number, row: number) => string;
  size?: number;
  color?: string;
  disabled?: boolean;
}

const STEP: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** Every spot on the way from a to b, so a fast drag leaves no gaps. */
function between(a: Dot, b: Dot): Dot[] {
  const steps = Math.max(Math.abs(b.col - a.col), Math.abs(b.row - a.row), 1);
  return Array.from({ length: steps }, (_, i) => {
    const t = (i + 1) / steps;
    return dot(Math.round(a.col + (b.col - a.col) * t), Math.round(a.row + (b.row - a.row) * t));
  });
}

/** A square grid to draw dots on: click to add or remove one, or drag to paint. It fills its container's width. */
export function DotGrid({
  value,
  onChange,
  label,
  spotLabel,
  size = GRID_SIZE,
  color = C.BLUE,
  disabled = false,
}: DotGridProps) {
  const [focused, setFocused] = useState<Dot>(dot(0, 0));
  const nodes = useRef(new Map<string, SVGGElement>());
  /** The drag in progress. Holds its own dots, since several moves can arrive before a render. */
  const stroke = useRef<{ id: number; add: boolean; last: Dot; dots: Map<string, Dot> } | null>(null);
  const filled = new Set(value.map(keyOf));

  const focus = (d: Dot) => {
    setFocused(d);
    nodes.current.get(keyOf(d))?.focus();
  };
  const spot = (e: React.PointerEvent<SVGSVGElement>): Dot => {
    const r = e.currentTarget.getBoundingClientRect();
    const clamp = (v: number) => Math.min(size - 1, Math.max(0, Math.floor(v * size)));
    return dot(clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height));
  };
  const paint = (spots: Dot[]) => {
    const s = stroke.current;
    if (!s) return;
    const before = s.dots.size;
    for (const d of spots) {
      if (s.add) s.dots.set(keyOf(d), d);
      else s.dots.delete(keyOf(d));
    }
    if (s.dots.size !== before) onChange([...s.dots.values()]);
  };

  const onDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (disabled || !e.isPrimary || e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const d = spot(e);
    focus(d);
    stroke.current = {
      id: e.pointerId,
      add: !filled.has(keyOf(d)),
      last: d,
      dots: new Map(value.map((v) => [keyOf(v), v])),
    };
    paint([d]);
  };
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const s = stroke.current;
    if (!s || s.id !== e.pointerId) return;
    const d = spot(e);
    if (sameDot(d, s.last)) return;
    paint(between(s.last, d));
    s.last = d;
  };
  const onEnd = () => {
    stroke.current = null;
  };

  const onKey = (e: React.KeyboardEvent, d: Dot) => {
    const step = STEP[e.key];
    if (step) {
      const [col, row] = [d.col + step[0], d.row + step[1]];
      if (col >= 0 && row >= 0 && col < size && row < size) focus(dot(col, row));
    } else if ((e.key === " " || e.key === "Enter") && !disabled) {
      onChange(filled.has(keyOf(d)) ? value.filter((v) => !sameDot(v, d)) : [...value, d]);
    } else return;
    e.preventDefault();
  };

  return (
    <svg
      className="dots-grid"
      viewBox={`0 0 ${size} ${size}`}
      role="group"
      aria-label={label}
      aria-disabled={disabled}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onEnd}
      onPointerCancel={onEnd}
    >
      {Array.from({ length: size * size }, (_, i) => {
        const d = dot(i % size, Math.floor(i / size));
        const key = keyOf(d);
        const on = filled.has(key);
        return (
          <g
            key={key}
            ref={(el) => {
              if (el) nodes.current.set(key, el);
              else nodes.current.delete(key);
            }}
            className="dots-dot"
            role="checkbox"
            aria-checked={on}
            aria-disabled={disabled}
            aria-label={spotLabel(d.col + 1, d.row + 1)}
            tabIndex={sameDot(d, focused) ? 0 : -1}
            onFocus={() => setFocused(d)}
            onKeyDown={(e) => onKey(e, d)}
          >
            <circle className="dots-focus" cx={d.col + 0.5} cy={d.row + 0.5} r={0.44} />
            <circle cx={d.col + 0.5} cy={d.row + 0.5} r={on ? 0.32 : 0.09} fill={on ? color : C.GREY} />
          </g>
        );
      })}
    </svg>
  );
}
