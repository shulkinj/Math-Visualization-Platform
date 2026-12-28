import type { KeyboardEvent, PointerEvent } from "react";
import { C } from "../../theme/colors";
import { SvgTex } from "../Tex";
import { tileColor } from "./boardLayout";
import "./tiles.css";

export interface TileViewProps {
  kind: string;
  /** TeX label for the area, e.g. "x^2". */
  label: string;
  /** Position and size in SVG user units. */
  x: number;
  y: number;
  w: number;
  h: number;
  sign?: 1 | -1;
  /** Side labels (TeX-free symbols like "x", "1"), drawn inside the top and left edges. */
  dims?: { w: string; h: string } | null;
  selected?: boolean;
  highlighted?: boolean;
  /** Drawn with a red edge, e.g. when overlapping. */
  warn?: boolean;
  /** A dashed preview of where a dragged tile will land. */
  ghost?: boolean;
  dragging?: boolean;
  /** Extra invisible padding (user units) so small tiles are easy to grab. */
  hitPad?: number;
  /** Bigger lettering, for when tiles are drawn small. */
  roomyLabel?: boolean;
  /** Turns off the slide transition (while dragging). */
  instant?: boolean;
  ariaLabel?: string;
  tabIndex?: number;
  onPointerDown?: (e: PointerEvent<SVGGElement>) => void;
  onPointerMove?: (e: PointerEvent<SVGGElement>) => void;
  onPointerUp?: (e: PointerEvent<SVGGElement>) => void;
  onPointerCancel?: (e: PointerEvent<SVGGElement>) => void;
  onKeyDown?: (e: KeyboardEvent<SVGGElement>) => void;
}

const italic = (s: string) => (s === "1" ? "KaTeX_Main, serif" : "KaTeX_Math, serif");

/** One algebra tile: a filled rectangle in its kind's colour, labelled with its area when it's big enough. */
export function TileView({
  kind,
  label,
  x,
  y,
  w,
  h,
  sign = 1,
  dims,
  selected,
  highlighted,
  warn,
  ghost,
  dragging,
  hitPad = 0,
  roomyLabel,
  instant,
  ariaLabel,
  tabIndex,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onKeyDown,
}: TileViewProps) {
  const color = tileColor(kind);
  const small = Math.min(w, h);
  const cls = ["tb-tile", ghost && "ghost", dragging && "dragging", instant && "instant", selected && "selected"]
    .filter(Boolean)
    .join(" ");
  const font = roomyLabel ? Math.min(48, small * 0.62) : Math.min(26, small * 0.42);
  return (
    <g
      className={cls}
      style={{ transform: `translate(${x}px, ${y}px)` }}
      role={tabIndex !== undefined ? "button" : undefined}
      aria-label={ariaLabel}
      tabIndex={tabIndex}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onKeyDown={onKeyDown}
    >
      {hitPad > 0 && <rect x={-hitPad} y={-hitPad} width={w + 2 * hitPad} height={h + 2 * hitPad} fill="transparent" />}
      {highlighted && (
        <rect className="tb-glow" x={-4} y={-4} width={w + 8} height={h + 8} rx={5} fill="none" stroke={color} />
      )}
      <rect
        className="tb-rect"
        x={1.5}
        y={1.5}
        width={Math.max(0, w - 3)}
        height={Math.max(0, h - 3)}
        rx={3}
        fill={color}
        fillOpacity={ghost ? 0.12 : sign < 0 ? 0.15 : 0.5}
        stroke={warn ? C.RED : color}
        strokeWidth={warn ? 4 : 2.5}
        strokeDasharray={ghost || sign < 0 ? "6 5" : undefined}
      />
      {!ghost && small >= (roomyLabel ? 10 : 30) && (
        <foreignObject x={0} y={0} width={w} height={h} pointerEvents="none">
          <div className="tb-label" style={{ fontSize: font }}>
            <SvgTex>{sign < 0 ? `-${label}` : label}</SvgTex>
          </div>
        </foreignObject>
      )}
      {dims && !ghost && (
        <g className="tb-dims" pointerEvents="none">
          <text x={w / 2} y={13} textAnchor="middle" fontFamily={italic(dims.w)}>
            {dims.w}
          </text>
          <text x={7} y={h / 2} dominantBaseline="middle" fontFamily={italic(dims.h)}>
            {dims.h}
          </text>
        </g>
      )}
    </g>
  );
}
