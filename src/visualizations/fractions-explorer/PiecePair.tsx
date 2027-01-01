import { motion } from "motion/react";
import { SvgTex } from "../../components/Tex";
import { smooth } from "../../core/animation";
import { C } from "../../theme/colors";
import { Bar, BAR_H } from "./Bar";
import { fracTex, pieceName, value, type Frac } from "./logic";

/** One bar of the pair. The id stays with a fraction as it moves from the lower row to the upper one. */
export interface PairBar {
  id: string | number;
  f: Frac;
}

interface Props {
  x: number;
  /** Width of the whole bar (all its wholes together). */
  width: number;
  yTop: number;
  yLow: number;
  top: PairBar;
  /** The same amount after the move, if it has been made. */
  low: PairBar | null;
  /** How many smaller pieces make one bigger piece. Null when nothing is being grouped or split. */
  k: number | null;
  /** Changes when the same groups are tried again, so that they're drawn again. */
  again?: number;
  /** Which row has the smaller pieces. */
  smaller: "top" | "low";
  color: string;
  /** Show an empty dashed bar where the bigger pieces will go. */
  slot?: boolean;
  /** Where the lower bar comes from, if it was just made. Otherwise it appears in place. */
  animate?: boolean;
  /** Size of the words, in scene units. */
  textSize?: number;
}

/** Text that stays readable over lines. */
function Note({ x, y, children, fill = C.WHITE, size }: NoteProps) {
  return (
    <text x={x} y={y} fill={fill} fontSize={size} stroke={C.BG} strokeWidth={6} paintOrder="stroke">
      {children}
    </text>
  );
}
interface NoteProps {
  x: number;
  y: number;
  children: React.ReactNode;
  fill?: string;
  size: number;
}

/**
 * The same amount drawn twice, with smaller pieces in one row and bigger pieces in the other, lined up so you can
 * see which smaller pieces make each bigger one.
 */
export function PiecePair({
  x,
  width,
  yTop,
  yLow,
  top,
  low,
  k,
  again,
  smaller,
  color,
  slot,
  animate,
  textSize = 27,
}: Props) {
  const units = Math.max(1, Math.ceil(value(top.f) - 1e-9));
  const unitW = width / units;
  const small = smaller === "top" ? top.f : low?.f;
  const ySmall = smaller === "top" ? yTop : yLow;
  const groups = k && small ? (small.d * units) / k : 0;
  const groupW = groups ? width / groups : 0;
  const gapTop = yTop + BAR_H;
  /** Beside the highlighted piece, but never past the end of the bar. */
  const noteX = Math.max(x + 6, Math.min(x + groupW + 14, x + width - textSize * 9.5));
  const rows = low ? [top, low] : [top];

  const nameFor = (f: Frac, row: "top" | "low") => {
    const size = !low || !k ? "Pieces" : row === smaller ? "Smaller pieces" : "Bigger pieces";
    return `${size}: ${pieceName(f.d)}, ${f.n} shaded`;
  };

  return (
    <g>
      {/* One bigger piece and the smaller pieces it's made of. */}
      {low && k && (
        <motion.g
          key={`link-${top.id}-${low.id}`}
          initial={animate ? { opacity: 0 } : false}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, delay: animate ? 0.9 : 0 }}
        >
          <rect x={x} y={gapTop} width={groupW} height={yLow - gapTop} fill={C.YELLOW} fillOpacity={0.16} />
          {Array.from({ length: groups + 1 }, (_, i) => (
            <line
              key={i}
              x1={x + i * groupW}
              x2={x + i * groupW}
              y1={gapTop}
              y2={yLow}
              stroke={i < 2 ? C.YELLOW : C.GREY}
              strokeOpacity={i < 2 ? 0.9 : 0.45}
              strokeDasharray="4 6"
              strokeWidth={2}
            />
          ))}
          <Note size={textSize} x={noteX} y={gapTop + (yLow - gapTop) * 0.45} fill={C.YELLOW}>
            {`${k} smaller = 1 bigger`}
          </Note>
        </motion.g>
      )}

      {slot && !low && (
        <g>
          <rect
            x={x}
            y={yLow}
            width={width}
            height={BAR_H}
            fill="none"
            stroke={C.GREY}
            strokeOpacity={0.7}
            strokeWidth={2}
            strokeDasharray="8 8"
          />
          <text x={x + width / 2} y={yLow + BAR_H / 2 + 7} textAnchor="middle" fill={C.GREY} fontSize={textSize}>
            Your bigger pieces will go here
          </text>
        </g>
      )}

      {rows.map(({ id, f }, i) => {
        const y = i === 0 ? yTop : yLow;
        return (
          <motion.g
            key={id}
            initial={i === 1 && animate ? { y: yTop, opacity: 0 } : false}
            animate={{ y, opacity: 1 }}
            transition={{ duration: 0.9, ease: smooth }}
          >
            <Note size={textSize} x={x} y={i === 0 ? -12 : BAR_H + textSize + 5}>
              {nameFor(f, i === 0 ? "top" : "low")}
            </Note>
            <foreignObject x={x - 90} y={0} width={76} height={BAR_H}>
              <div className="fx-label fx-label-pair">
                <SvgTex>{fracTex(f, color)}</SvgTex>
              </div>
            </foreignObject>
            <Bar f={f} x={x} y={0} unitW={unitW} color={color} units={units} />
          </motion.g>
        );
      })}

      {/* Loops around each group: a group must be all shaded or all empty to become one bigger piece. */}
      {k &&
        small &&
        Array.from({ length: groups }, (_, i) => {
          const shaded = Math.min(k, Math.max(0, small.n - i * k));
          const mixed = shaded > 0 && shaded < k;
          return (
            <motion.rect
              key={`${small.n}/${small.d}-${k}-${i}-${again}`}
              x={x + i * groupW + 4}
              y={ySmall + 5}
              width={groupW - 8}
              height={BAR_H - 10}
              rx={9}
              fill={mixed ? C.RED : "none"}
              fillOpacity={0.3}
              stroke={mixed ? C.RED : shaded ? C.YELLOW : C.GREY}
              strokeWidth={mixed ? 5 : 3.5}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{
                duration: 0.35,
                delay: (smaller === "low" && animate ? 1 : 0.1) + Math.min(0.6, i * 0.08),
              }}
            />
          );
        })}
    </g>
  );
}
