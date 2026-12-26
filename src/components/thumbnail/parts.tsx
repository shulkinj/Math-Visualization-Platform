import { C, MANIM } from "../../theme/colors";

/** Text with its own color. Letters used as variables should be `italic`. */
export type Piece = string | { text: string; color?: string; italic?: boolean; opacity?: number };

/** A line of math or words, centered on `x` unless `anchor` says otherwise. */
export function Label({
  x,
  y,
  size = 14,
  color = C.WHITE,
  opacity = 1,
  anchor = "middle",
  children,
}: {
  x: number;
  y: number;
  size?: number;
  color?: string;
  opacity?: number;
  anchor?: "start" | "middle" | "end";
  children: Piece | Piece[];
}) {
  const pieces = Array.isArray(children) ? children : [children];
  return (
    <text
      x={x}
      y={y}
      fontSize={size}
      fill={color}
      opacity={opacity}
      textAnchor={anchor}
      fontFamily="KaTeX_Main, serif"
      style={{ whiteSpace: "pre" }}
    >
      {pieces.map((p, i) =>
        typeof p === "string" ? (
          p
        ) : (
          <tspan
            key={i}
            fill={p.color}
            fillOpacity={p.opacity}
            fontFamily={p.italic ? "KaTeX_Math, serif" : undefined}
            fontStyle={p.italic ? "italic" : undefined}
          >
            {p.text}
          </tspan>
        ),
      )}
    </text>
  );
}

/** A number line across the picture, with a tick at each whole number and numbers under those in `labels`. */
export function Axis({
  y,
  at,
  from,
  to,
  labels = [],
}: {
  y: number;
  /** Where a number goes, from left to right. */
  at: (n: number) => number;
  from: number;
  to: number;
  labels?: number[];
}) {
  return (
    <g stroke={MANIM.GREY_B} strokeWidth={1}>
      <line x1={4} x2={156} y1={y} y2={y} />
      {Array.from({ length: to - from + 1 }, (_, i) => from + i).map((n) => (
        <line key={n} x1={at(n)} x2={at(n)} y1={y - 2.5} y2={y + 2.5} />
      ))}
      <g stroke="none">
        {labels.map((n) => (
          <Label key={n} x={at(n)} y={y + 13} size={8.5} color={MANIM.GREY_B}>
            {String(n).replace("-", "−")}
          </Label>
        ))}
      </g>
    </g>
  );
}
