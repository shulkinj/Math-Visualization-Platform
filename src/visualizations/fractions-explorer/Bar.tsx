import { AnimatePresence, motion } from "motion/react";
import { smooth } from "../../core/animation";
import { C } from "../../theme/colors";
import { cutKey } from "./cuts";
import { value, type Frac } from "./logic";

export const BAR_H = 62;

interface BarProps {
  f: Frac;
  x: number;
  y: number;
  /** Width of one unit (a whole, or one divisor when dividing). */
  unitW: number;
  color: string;
  /** How many unit outlines to draw. */
  units?: number;
  /** Wait this long before showing the shading (so a combine animation can land first). */
  shadeDelay?: number;
  /** Changes when this bar was just split or grouped: flashes its outline. */
  pulseKey?: number | null;
  /** Number each unit (used when dividing: "how many fit"). */
  numberUnits?: boolean;
  /** Draw the last part-unit beyond the shading with a dashed outline. */
  dashOverflow?: boolean;
}

export function Bar({ f, x, y, unitW, color, units, shadeDelay = 0, pulseKey, numberUnits, dashOverflow }: BarProps) {
  const v = value(f);
  const n = units ?? Math.max(1, Math.ceil(v - 1e-9));
  const cuts: { key: string; x: number }[] = [];
  for (let u = 0; u < n; u++)
    for (let j = 1; j < f.d; j++) cuts.push({ key: `${u}:${cutKey(j, f.d)}`, x: (u + j / f.d) * unitW });
  return (
    <g transform={`translate(${x},${y})`}>
      <motion.rect
        height={BAR_H}
        fill={color}
        initial={{ width: v * unitW, opacity: shadeDelay ? 0 : 0.8 }}
        animate={{ width: v * unitW, opacity: 0.8 }}
        transition={{ duration: 0.8, ease: smooth, opacity: { delay: shadeDelay, duration: 0.5 } }}
      />
      <AnimatePresence initial={false}>
        {cuts.map((c, i) => (
          <motion.line
            key={c.key}
            x1={c.x}
            x2={c.x}
            y1={0}
            y2={BAR_H}
            stroke={C.WHITE}
            strokeWidth={1.4}
            strokeOpacity={0.85}
            style={{ transformBox: "fill-box", originY: 0.5 }}
            initial={{ scaleY: 0, opacity: 0 }}
            animate={{ scaleY: 1, opacity: 1 }}
            exit={{ scaleY: 0, opacity: 0 }}
            transition={{ duration: 0.55, ease: smooth, delay: Math.min(0.5, (i % 40) * 0.012) }}
          />
        ))}
      </AnimatePresence>
      {Array.from({ length: n }, (_, u) => {
        const dashed = dashOverflow && u + 1 > v + 1e-9;
        return (
          <g key={u}>
            <rect
              x={u * unitW}
              y={0}
              width={unitW}
              height={BAR_H}
              fill="none"
              stroke={C.WHITE}
              strokeWidth={3}
              strokeDasharray={dashed ? "8 6" : undefined}
              strokeOpacity={dashed ? 0.55 : 1}
            />
            {numberUnits && (
              <motion.g
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: shadeDelay ? shadeDelay - 0.6 + u * 0.05 : 0 }}
              >
                <text
                  x={(u + 0.5) * unitW}
                  y={BAR_H + 26}
                  textAnchor="middle"
                  fill={dashed ? C.GREY : C.YELLOW}
                  fontSize={20}
                >
                  {dashed ? `part of ${u + 1}` : u + 1}
                </text>
              </motion.g>
            )}
          </g>
        );
      })}
      {pulseKey != null && (
        <motion.rect
          key={pulseKey}
          transform="translate(-4,-4)"
          width={n * unitW + 8}
          height={BAR_H + 8}
          fill="none"
          stroke={C.YELLOW}
          strokeWidth={4}
          rx={4}
          initial={{ opacity: 0.9 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 1.1, ease: "easeOut", delay: 0.3 }}
        />
      )}
    </g>
  );
}
