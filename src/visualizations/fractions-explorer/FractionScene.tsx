import { AnimatePresence, motion } from "motion/react";
import { Tex } from "../../components/Tex";
import { smooth } from "../../core/animation";
import { C } from "../../theme/colors";
import { answer, fracTex, gcd, OP_TEX, value, type FState, type Frac, type Move, type Problem } from "./logic";

export const VB_W = 1000;
export const VB_H = 430;
const LABEL_W = 150;
const BAR_X = 175;
const BAR_SPAN = 790;
const BAR_H = 62;
const SQUARE = 330;

export interface SceneColors {
  a: string;
  b: string;
  r: string;
}

/** The move that led to the state on screen, if it was just played (so it should animate). */
export interface Anim {
  key: number;
  move: Move;
}

/* ------------------------------------------------------------------ bars */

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

/** Key for a cut at j/d that survives splits and groups, so lines that stay put don't redraw. */
const cutKey = (j: number, d: number) => {
  const g = gcd(j, d);
  return `${j / g}/${d / g}`;
};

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

/** A TeX label in the scene, right-aligned in the label column. */
function Label({ y, tex, h = BAR_H }: { y: number; tex: string; h?: number }) {
  return (
    <foreignObject x={0} y={y} width={LABEL_W} height={h}>
      <div className="fx-label">
        <Tex>{tex}</Tex>
      </div>
    </foreignObject>
  );
}

/* ------------------------------------------------------------------ the whole scene */

export interface SceneProps {
  problem: Problem;
  state: FState;
  colors: SceneColors;
  anim: Anim | null;
  /** Dividing: show "= ?" by the answer bar while the working is still going on. */
  hideAnswer?: boolean;
}

export function FractionScene(props: SceneProps) {
  return (
    <svg className="fx-scene" viewBox={`0 0 ${VB_W} ${VB_H}`} preserveAspectRatio="xMidYMid meet" role="img">
      {props.problem.op === "mul" ? <AreaScene {...props} /> : <BarScene {...props} />}
    </svg>
  );
}

const pulseFor = (anim: Anim | null, which: "a" | "b" | "r") =>
  anim && (anim.move.kind === "split" || anim.move.kind === "group") && anim.move.which === which ? anim.key : null;

/** Rows of bars: adding, taking away, dividing and simplifying. */
function BarScene({ problem: p, state: s, colors, anim, hideAnswer }: SceneProps) {
  if (p.op === "reduce") {
    const W = BAR_SPAN / Math.max(1, Math.ceil(value(s.a) - 1e-9));
    return (
      <>
        <Label y={170} tex={fracTex(s.a, colors.a)} />
        <Bar f={s.a} x={BAR_X} y={170} unitW={Math.min(W, BAR_SPAN)} color={colors.a} pulseKey={pulseFor(anim, "a")} />
      </>
    );
  }
  const b = s.b!;
  const total = p.op === "add" ? value(answer(p)) : value(s.a);
  const wholes = Math.max(1, Math.ceil(Math.max(total, value(s.a), value(b)) - 1e-9));
  const W = BAR_SPAN / wholes;
  const [yA, yB, yR] = [30, 150, 300];
  const r = s.result;
  const combined = !!anim && anim.move.kind === "combine" && !!r;
  const va = value(s.a) * W;
  const vb = value(b) * W;
  const fits = p.op === "div" ? Math.ceil(s.a.n / b.n - 1e-9) : 0;
  const shadeDelay = !combined ? 0 : p.op === "div" ? 1.1 + fits * 0.4 : 1.7;

  return (
    <>
      <Label y={yA} tex={fracTex(s.a, colors.a)} />
      <Bar
        f={s.a}
        x={BAR_X}
        y={yA}
        unitW={W}
        color={colors.a}
        units={Math.max(1, Math.ceil(value(s.a) - 1e-9))}
        pulseKey={pulseFor(anim, "a")}
      />
      <Label y={yB} tex={`${OP_TEX[p.op]}\\; ${fracTex(b, colors.b)}`} />
      <Bar
        f={b}
        x={BAR_X}
        y={yB}
        unitW={W}
        color={colors.b}
        units={Math.max(1, Math.ceil(value(b) - 1e-9))}
        pulseKey={pulseFor(anim, "b")}
      />

      {r && (
        <>
          <line x1={BAR_X} x2={BAR_X + BAR_SPAN} y1={yR - 40} y2={yR - 40} stroke={C.GREY} strokeOpacity={0.4} />
          <Label y={yR} tex={hideAnswer ? "=\\; ?" : `=\\; ${fracTex(r, colors.r)}`} />
          {p.op === "div" ? (
            <Bar
              f={r}
              x={BAR_X}
              y={yR}
              unitW={vb}
              color={colors.r}
              units={Math.ceil(value(r) - 1e-9)}
              shadeDelay={shadeDelay}
              pulseKey={pulseFor(anim, "r")}
              numberUnits
              dashOverflow
            />
          ) : (
            <Bar
              f={r}
              x={BAR_X}
              y={yR}
              unitW={W}
              color={colors.r}
              units={Math.max(1, Math.ceil(value(r) - 1e-9))}
              shadeDelay={shadeDelay}
              pulseKey={pulseFor(anim, "r")}
            />
          )}
          {combined && (
            <CombineFlight
              key={anim!.key}
              op={p.op}
              va={va}
              vb={vb}
              yA={yA}
              yB={yB}
              yR={yR}
              colors={colors}
              fits={fits}
            />
          )}
        </>
      )}
    </>
  );
}

/** The shaded parts flying down into the answer row, then fading as the answer's own shading appears. */
function CombineFlight({
  op,
  va,
  vb,
  yA,
  yB,
  yR,
  colors,
  fits,
}: {
  op: Problem["op"];
  va: number;
  vb: number;
  yA: number;
  yB: number;
  yR: number;
  colors: SceneColors;
  fits: number;
}) {
  const fly = { duration: 0.8, ease: smooth };
  const blue = (
    <motion.g
      initial={{ y: yA - yR, opacity: 1 }}
      animate={{ y: 0, opacity: [1, 1, 0] }}
      transition={{ y: fly, opacity: { duration: op === "div" ? 1.4 + fits * 0.4 : 2.1, times: [0, 0.8, 1] } }}
    >
      <rect x={BAR_X} y={yR} width={va} height={BAR_H} fill={colors.a} fillOpacity={0.8} />
    </motion.g>
  );
  if (op === "add")
    return (
      <g pointerEvents="none">
        {blue}
        <motion.g
          initial={{ x: 0, y: yB - yR, opacity: 1 }}
          animate={{ x: va, y: 0, opacity: [1, 1, 0] }}
          transition={{
            x: { ...fly, delay: 0.6 },
            y: { ...fly, delay: 0.6 },
            opacity: { duration: 2.1, times: [0, 0.8, 1] },
          }}
        >
          <rect x={BAR_X} y={yR} width={vb} height={BAR_H} fill={colors.b} fillOpacity={0.8} />
        </motion.g>
      </g>
    );
  if (op === "sub")
    return (
      <g pointerEvents="none">
        {blue}
        {/* The part taken away: lands on the end of the first amount, then both vanish. */}
        <motion.g
          initial={{ x: 0, y: yB - yR, opacity: 1 }}
          animate={{ x: va - vb, y: 0, opacity: [1, 1, 1, 0] }}
          transition={{
            x: { ...fly, delay: 0.6 },
            y: { ...fly, delay: 0.6 },
            opacity: { duration: 1.9, times: [0, 0.6, 0.8, 1] },
          }}
        >
          <rect x={BAR_X} y={yR} width={vb} height={BAR_H} fill={colors.b} fillOpacity={0.9} />
          <line x1={BAR_X + 6} y1={yR + 6} x2={BAR_X + vb - 6} y2={yR + BAR_H - 6} stroke={C.RED} strokeWidth={4} />
          <line x1={BAR_X + vb - 6} y1={yR + 6} x2={BAR_X + 6} y2={yR + BAR_H - 6} stroke={C.RED} strokeWidth={4} />
        </motion.g>
      </g>
    );
  // Divide: lay copies of the divisor along the first amount, one at a time, counting.
  return (
    <g pointerEvents="none">
      {blue}
      <defs>
        <clipPath id="fx-fit">
          <rect x={BAR_X} y={yR - 10} width={va} height={BAR_H + 20} />
        </clipPath>
      </defs>
      <g clipPath="url(#fx-fit)">
        {Array.from({ length: fits }, (_, k) => (
          <motion.g
            key={k}
            initial={{ y: yB - yR, x: 0, opacity: 0 }}
            animate={{ y: 0, x: k * vb, opacity: [0, 1, 1, 0] }}
            transition={{
              x: { duration: 0.45, ease: smooth, delay: 0.9 + k * 0.4 },
              y: { duration: 0.45, ease: smooth, delay: 0.9 + k * 0.4 },
              opacity: { duration: 1.3 + (fits - k) * 0.4, delay: 0.9 + k * 0.4, times: [0, 0.1, 0.85, 1] },
            }}
          >
            <rect
              x={BAR_X + 2}
              y={yR + 2}
              width={vb - 4}
              height={BAR_H - 4}
              fill={colors.b}
              fillOpacity={0.35}
              stroke={colors.b}
              strokeWidth={3}
            />
          </motion.g>
        ))}
      </g>
    </g>
  );
}

/* ------------------------------------------------------------------ multiplying: the area model */

function AreaScene({ problem: p, state: s, colors, anim }: SceneProps) {
  const a = s.a;
  const b = s.b!;
  const [x0, y0] = [BAR_X - 20, 60];
  const colW = SQUARE / a.d;
  const rowH = SQUARE / b.d;
  const justAcross = anim?.move.kind === "across";
  const r = s.result;
  const vCuts = Array.from({ length: a.d - 1 }, (_, i) => ({ key: cutKey(i + 1, a.d), x: (i + 1) * colW }));
  const hCuts = Array.from({ length: b.d - 1 }, (_, i) => ({ key: cutKey(i + 1, b.d), y: (i + 1) * rowH }));
  const resultX = 600;
  void p;
  return (
    <>
      <foreignObject x={x0} y={8} width={SQUARE} height={44}>
        <div className="fx-label fx-label-top">
          <Tex>{`${fracTex(a, colors.a)}\\text{ of the square}`}</Tex>
        </div>
      </foreignObject>
      <g transform={`translate(${x0},${y0})`}>
        <motion.rect
          height={SQUARE}
          fill={colors.a}
          initial={false}
          animate={{ width: a.n * colW, opacity: 0.55 }}
          transition={{ duration: 0.8, ease: smooth }}
        />
        {s.across && (
          <>
            <motion.rect
              width={SQUARE}
              fill={colors.b}
              initial={justAcross ? { height: 0, opacity: 0 } : false}
              animate={{ height: b.n * rowH, opacity: 0.4 }}
              transition={{ duration: 0.8, ease: smooth, delay: justAcross ? 0.5 : 0 }}
            />
            <motion.rect
              fill={colors.r}
              initial={justAcross ? { opacity: 0 } : false}
              animate={{ opacity: 0.95, width: a.n * colW, height: b.n * rowH }}
              transition={{ duration: 0.6, delay: justAcross ? 1.4 : 0 }}
            />
          </>
        )}
        <AnimatePresence initial={false}>
          {vCuts.map((c) => (
            <motion.line
              key={`v${c.key}`}
              x1={c.x}
              x2={c.x}
              y1={0}
              y2={SQUARE}
              stroke={C.WHITE}
              strokeWidth={1.4}
              style={{ transformBox: "fill-box", originY: 0.5 }}
              initial={{ scaleY: 0, opacity: 0 }}
              animate={{ scaleY: 1, opacity: 1 }}
              exit={{ scaleY: 0, opacity: 0 }}
              transition={{ duration: 0.5, ease: smooth }}
            />
          ))}
          {s.across &&
            hCuts.map((c, i) => (
              <motion.line
                key={`h${c.key}`}
                x1={0}
                x2={SQUARE}
                y1={c.y}
                y2={c.y}
                stroke={C.WHITE}
                strokeWidth={1.4}
                style={{ transformBox: "fill-box", originX: 0 }}
                initial={{ scaleX: 0, opacity: 0 }}
                animate={{ scaleX: 1, opacity: 1 }}
                exit={{ scaleX: 0, opacity: 0 }}
                transition={{ duration: 0.5, ease: smooth, delay: justAcross ? 0.1 * i : 0 }}
              />
            ))}
        </AnimatePresence>
        <rect width={SQUARE} height={SQUARE} fill="none" stroke={C.WHITE} strokeWidth={3} />
      </g>
      {s.across && (
        <foreignObject x={0} y={y0} width={x0 - 12} height={Math.max(44, b.n * rowH)}>
          <motion.div
            className="fx-label"
            initial={justAcross ? { opacity: 0 } : false}
            animate={{ opacity: 1 }}
            transition={{ delay: justAcross ? 0.6 : 0 }}
          >
            <Tex>{`${fracTex(b, colors.b)}\\text{ of it}`}</Tex>
          </motion.div>
        </foreignObject>
      )}
      {r && (
        <motion.g
          initial={anim?.move.kind === "count" ? { opacity: 0, x: -140 } : false}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.9, ease: smooth }}
        >
          <foreignObject x={resultX} y={y0 + SQUARE / 2 - 100} width={SQUARE} height={50}>
            <div className="fx-label fx-label-left">
              <Tex>{`\\text{overlap} = ${fracTex(r, colors.r)}\\text{ of the square}`}</Tex>
            </div>
          </foreignObject>
          <Bar
            f={r}
            x={resultX}
            y={y0 + SQUARE / 2 - 40}
            unitW={SQUARE}
            color={colors.r}
            pulseKey={pulseFor(anim, "r")}
          />
        </motion.g>
      )}
    </>
  );
}
