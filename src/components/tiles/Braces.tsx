import { motion } from "motion/react";
import { smooth } from "../../core/animation";
import { SvgTex } from "../Tex";
import "./tiles.css";

const D = 14; // brace depth

/** A curly brace above a horizontal span, tip pointing up. */
const topPath = (x0: number, x1: number, y: number) => {
  const m = (x0 + x1) / 2;
  const q = D / 2;
  return `M${x0},${y} Q${x0},${y - q} ${x0 + q},${y - q} L${m - q},${y - q} Q${m},${y - q} ${m},${y - D} Q${m},${y - q} ${m + q},${y - q} L${x1 - q},${y - q} Q${x1},${y - q} ${x1},${y}`;
};

/** A curly brace left of a vertical span, tip pointing left. */
const leftPath = (x: number, y0: number, y1: number) => {
  const m = (y0 + y1) / 2;
  const q = D / 2;
  return `M${x},${y0} Q${x - q},${y0} ${x - q},${y0 + q} L${x - q},${m - q} Q${x - q},${m} ${x - D},${m} Q${x - q},${m} ${x - q},${m + q} L${x - q},${y1 - q} Q${x - q},${y1} ${x},${y1}`;
};

export interface BracesProps {
  /** Rectangle in SVG user units. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** TeX labels for the width and height. */
  wTex: string;
  hTex: string;
  /** Colours for the width and height braces and labels (default white). */
  wColor?: string;
  hColor?: string;
  /** Size of the labels, in user units. */
  font?: number;
}

/** Braces that slide in along the top and left of a rectangle, labelled with its side lengths. */
export function Braces({ x, y, w, h, wTex, hTex, wColor, hColor, font = 24 }: BracesProps) {
  const line = font * 1.5;
  const t = { duration: 1, ease: smooth };
  return (
    <g pointerEvents="none">
      <motion.g initial={{ opacity: 0, y: -30 }} animate={{ opacity: 1, y: 0 }} transition={t}>
        <path className="tb-brace" d={topPath(x, x + w, y - 6)} style={{ stroke: wColor }} />
        <foreignObject x={x + w / 2 - 150} y={y - 10 - D - line} width={300} height={line}>
          <div className="tb-brace-label" style={{ justifyContent: "center", color: wColor, fontSize: font }}>
            {/* data-side lets a page point at this label, e.g. with an arrow from a factor */}
            <span data-side="w">
              <SvgTex>{wTex}</SvgTex>
            </span>
          </div>
        </foreignObject>
      </motion.g>
      <motion.g initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} transition={{ ...t, delay: 0.25 }}>
        <path className="tb-brace" d={leftPath(x - 6, y, y + h)} style={{ stroke: hColor }} />
        <foreignObject x={x - 6 - D - 6 - 300} y={y + h / 2 - line / 2} width={300} height={line}>
          <div className="tb-brace-label" style={{ justifyContent: "flex-end", color: hColor, fontSize: font }}>
            <span data-side="h">
              <SvgTex>{hTex}</SvgTex>
            </span>
          </div>
        </foreignObject>
      </motion.g>
    </g>
  );
}
