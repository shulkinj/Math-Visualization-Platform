import { displaySizes, L, type Len, type Sym, type TileSystem } from "../../core/tiles";
import { SvgTex } from "../Tex";
import { UNIT } from "./boardLayout";
import "./tiles.css";

const productTex = (a: Sym, b: Sym) => {
  if (a === "1") return b;
  if (b === "1") return a;
  return a === b ? `${a}^2` : `${a}${b}`;
};

export interface AreaModelOverlayProps {
  system: TileSystem;
  w: Len;
  h: Len;
  /** Top-left corner, in SVG user units. */
  x: number;
  y: number;
  /** "model" labels every partial product; "outline" just draws the grid of pieces (for hints). */
  variant?: "model" | "outline";
  /** Biggest size for the labels, in user units. */
  font?: number;
}

/**
 * The area model: the rectangle w × h cut into one cell per pair of pieces,
 * each labelled with its partial product (x·x = x², x·1 = x, 1·1 = 1).
 */
export function AreaModelOverlay({ system, w, h, x, y, variant = "model", font = 15 }: AreaModelOverlayProps) {
  const sizes = displaySizes(system);
  const cols = L.pieces(w, system.basis);
  const rows = L.pieces(h, system.basis);
  const step = (ps: Sym[]) => {
    let at = 0;
    return ps.map((s) => {
      const size = L.evaluate({ [s]: 1 }, sizes) * UNIT;
      const out = { s, at, size };
      at += size;
      return out;
    });
  };
  const cs = step(cols);
  const rs = step(rows);
  const W = cs.reduce((a, c) => a + c.size, 0);
  const H = rs.reduce((a, r) => a + r.size, 0);
  const line = variant === "outline" ? "tb-outline-line" : "tb-area-line";

  return (
    <g pointerEvents="none" transform={`translate(${x} ${y})`}>
      {variant === "outline" && <rect className="tb-outline" x={0} y={0} width={W} height={H} />}
      {cs.slice(1).map((c, i) => (
        <line key={`c${i}`} className={line} x1={c.at} y1={0} x2={c.at} y2={H} />
      ))}
      {rs.slice(1).map((r, i) => (
        <line key={`r${i}`} className={line} x1={0} y1={r.at} x2={W} y2={r.at} />
      ))}
      {variant === "model" &&
        rs.flatMap((r, i) =>
          cs.map((c, j) => {
            const full = c.size >= 3.5 * UNIT && r.size >= 0.9 * UNIT;
            const tex = full ? `${c.s} \\cdot ${r.s} = ${productTex(c.s, r.s)}` : productTex(c.s, r.s);
            return (
              <foreignObject key={`${i}-${j}`} x={c.at} y={r.at} width={c.size} height={r.size}>
                <div className="tb-area-label" style={{ fontSize: Math.min(font, r.size * 0.45, c.size * 0.45) }}>
                  <SvgTex>{tex}</SvgTex>
                </div>
              </foreignObject>
            );
          }),
        )}
    </g>
  );
}
