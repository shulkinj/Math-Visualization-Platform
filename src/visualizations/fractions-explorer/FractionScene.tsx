import { AnimatePresence, motion } from "motion/react";
import { useStageSize } from "../../components/Stage";
import { SvgTex } from "../../components/Tex";
import { smooth } from "../../core/animation";
import { C } from "../../theme/colors";
import { Bar, BAR_H } from "./Bar";
import { cutKey } from "./cuts";
import { answer, fracTex, isReduced, OP_TEX, value, type FState, type Frac, type Move, type Problem } from "./logic";
import { PiecePair } from "./PiecePair";

export const VB_W = 1000;
export const VB_H = 430;
const LABEL_W = 150;
const BAR_X = 175;
const BAR_SPAN = 790;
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

/** A TeX label in the scene, right-aligned in the label column. */
function Label({ y, tex, h = BAR_H }: { y: number; tex: string; h?: number }) {
  return (
    <foreignObject x={0} y={y} width={LABEL_W} height={h}>
      <div className="fx-label">
        <SvgTex>{tex}</SvgTex>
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
  /** How many moves led to `state`. */
  step: number;
  /** The state before the last split or group, and that move, to compare the pieces before and after. */
  prev: { state: FState; move: Move } | null;
  /** The grouping being tried on `state` right now: being worked out, or one that doesn't fit. */
  trying: { which: "a" | "b" | "r"; k: number; again?: number } | null;
  /** Dividing: show "= ?" by the answer bar while the working is still going on. */
  hideAnswer?: boolean;
}

export function FractionScene(props: SceneProps) {
  return (
    <svg className="fx-scene" viewBox={`0 0 ${VB_W} ${VB_H}`} preserveAspectRatio="xMidYMid meet" role="img">
      {props.problem.op === "mul" ? (
        <AreaScene {...props} />
      ) : props.problem.op === "reduce" ? (
        <Compare {...props} which="a" x={BAR_X} width={BAR_SPAN} yTop={70} yLow={270} color={props.colors.a} slot />
      ) : (
        <BarScene {...props} />
      )}
    </svg>
  );
}

const pulseFor = (anim: Anim | null, which: "a" | "b" | "r") =>
  anim && (anim.move.kind === "split" || anim.move.kind === "group") && anim.move.which === which ? anim.key : null;

interface CompareProps extends SceneProps {
  which: "a" | "r";
  x: number;
  width: number;
  yTop: number;
  yLow: number;
  color: string;
  slot?: boolean;
}

/** One fraction being split or grouped: its pieces before the move lined up with its pieces after. */
function Compare({ state, step, prev, trying, anim, which, ...pair }: CompareProps) {
  const { tall } = useStageSize();
  const pick = (s: FState): Frac => (which === "a" ? s.a : s.result!);
  const now = { id: step, f: pick(state) };
  const trial = trying?.which === which ? trying.k : null;
  const last =
    trial === null && prev && (prev.move.kind === "split" || prev.move.kind === "group") && prev.move.which === which
      ? { state: prev.state, move: prev.move }
      : null;
  return (
    <PiecePair
      x={pair.x}
      width={pair.width}
      yTop={pair.yTop}
      yLow={pair.yLow}
      color={pair.color}
      slot={pair.slot && !isReduced(now.f)}
      top={last ? { id: step - 1, f: pick(last.state) } : now}
      low={last ? now : null}
      k={last ? last.move.k : trial}
      again={trial === null ? undefined : trying?.again}
      smaller={last?.move.kind === "split" ? "low" : "top"}
      animate={anim !== null}
      textSize={tall && pair.width > 500 ? 38 : undefined}
    />
  );
}

/** Rows of bars: adding, taking away and dividing. */
function BarScene({ problem: p, state: s, colors, anim, hideAnswer }: SceneProps) {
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

/** a × b is "a of b": b is shaded in columns (the bigger pieces), then a of that part is taken in rows. */
function AreaScene(props: SceneProps) {
  const { state: s, colors, anim, trying, prev } = props;
  const rows = s.a;
  const cols = s.b!;
  const [x0, y0] = [BAR_X - 20, 60];
  const colW = SQUARE / cols.d;
  const rowH = SQUARE / rows.d;
  const shadedW = cols.n * colW;
  const takenH = rows.n * rowH;
  const justAcross = anim?.move.kind === "across";
  const r = s.result;
  const vCuts = Array.from({ length: cols.d - 1 }, (_, i) => ({ key: cutKey(i + 1, cols.d), x: (i + 1) * colW }));
  const hCuts = Array.from({ length: rows.d - 1 }, (_, i) => ({ key: cutKey(i + 1, rows.d), y: (i + 1) * rowH }));
  const wait = (t: number) => (justAcross ? t : 0);
  const comparing =
    r && (trying?.which === "r" || (prev?.move.kind === "group" && prev.move.which === "r" && prev.state.result));
  return (
    <>
      <foreignObject x={x0} y={8} width={SQUARE} height={44}>
        <div className="fx-label fx-label-top">
          <SvgTex>{`${fracTex(cols, colors.b)}\\text{ of the square}`}</SvgTex>
        </div>
      </foreignObject>
      <g transform={`translate(${x0},${y0})`}>
        <motion.rect
          height={SQUARE}
          fill={colors.b}
          initial={false}
          animate={{ width: shadedW, opacity: s.across ? 0.3 : 0.6 }}
          transition={{ duration: 0.8, ease: smooth, opacity: { duration: 0.6, delay: wait(1) } }}
        />
        {s.across && (
          <motion.rect
            fill={colors.r}
            initial={justAcross ? { opacity: 0, width: shadedW, height: takenH } : false}
            animate={{ opacity: 0.95, width: shadedW, height: takenH }}
            transition={{ duration: 0.6, delay: wait(1) }}
          />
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
              strokeWidth={3}
              style={{ transformBox: "fill-box", originY: 0.5 }}
              initial={{ scaleY: 0, opacity: 0 }}
              animate={{ scaleY: 1, opacity: 1 }}
              exit={{ scaleY: 0, opacity: 0 }}
              transition={{ duration: 0.5, ease: smooth }}
            />
          ))}
          {/* First only the shaded part is cut, then the cuts carry on so every piece of the square matches. */}
          {s.across &&
            hCuts.flatMap((c, i) => [
              <motion.line
                key={`h${c.key}`}
                x1={0}
                y1={c.y}
                y2={c.y}
                stroke={C.WHITE}
                strokeWidth={1.4}
                initial={{ x2: 0, opacity: 0 }}
                animate={{ x2: shadedW, opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.5, ease: smooth, delay: wait(0.2 + 0.08 * i) }}
              />,
              <motion.line
                key={`e${c.key}`}
                x1={shadedW}
                y1={c.y}
                y2={c.y}
                stroke={C.WHITE}
                strokeWidth={1.4}
                strokeDasharray="6 5"
                initial={{ x2: shadedW, opacity: 0 }}
                animate={{ x2: SQUARE, opacity: 0.75 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.6, ease: smooth, delay: wait(1.8) }}
              />,
            ])}
        </AnimatePresence>
        <rect width={SQUARE} height={SQUARE} fill="none" stroke={C.WHITE} strokeWidth={3} />
      </g>
      {s.across && (
        <motion.g
          initial={justAcross ? { opacity: 0 } : false}
          animate={{ opacity: 1 }}
          transition={{ delay: wait(1) }}
        >
          <path d={`M${x0 - 8},${y0 + 2} h-10 v${takenH - 4} h10`} fill="none" stroke={colors.a} strokeWidth={3} />
          <foreignObject x={0} y={y0 + takenH / 2 - 30} width={x0 - 12} height={60}>
            <div className="fx-label">
              <SvgTex>{`${fracTex(rows, colors.a)}\\text{ of it}`}</SvgTex>
            </div>
          </foreignObject>
        </motion.g>
      )}
      {!comparing && (
        <PieceKey rows={rows} cols={cols} across={s.across} solved={!!r} colors={colors} delay={wait(1.8)} />
      )}
      {r && (
        <motion.g
          initial={anim?.move.kind === "count" ? { opacity: 0 } : false}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.9, ease: smooth }}
        >
          <Compare
            {...props}
            which="r"
            x={KEY_X}
            width={SQUARE}
            yTop={comparing ? 85 : 348}
            yLow={265}
            color={colors.r}
          />
        </motion.g>
      )}
    </>
  );
}

const KEY_X = 625;
const MINI = 104;

/** Beside the square: what one bigger piece and one smaller piece look like against the whole. */
function PieceKey({
  rows,
  cols,
  across,
  solved,
  colors,
  delay,
}: {
  rows: Frac;
  cols: Frac;
  across: boolean;
  /** Whether the student has said how many small pieces there are, so the key may too. */
  solved: boolean;
  colors: SceneColors;
  delay: number;
}) {
  const [w, h] = [MINI / cols.d, MINI / rows.d];
  const line = { stroke: C.WHITE, strokeOpacity: 0.45, strokeWidth: 1 };
  const columns = Array.from({ length: cols.d - 1 }, (_, i) => (
    <line key={`c${i}`} x1={(i + 1) * w} x2={(i + 1) * w} y1={0} y2={MINI} {...line} />
  ));
  const frame = <rect width={MINI} height={MINI} fill="none" stroke={C.WHITE} strokeWidth={2} />;
  return (
    <g>
      <g transform={`translate(${KEY_X - 70},42)`}>
        <rect width={w} height={MINI} fill={colors.b} fillOpacity={0.85} />
        {columns}
        {frame}
        <KeyText title="1 bigger piece" tex={`${fracTex({ n: 1, d: cols.d }, colors.b)}\\text{ of the square}`} />
      </g>
      {across && rows.d > 1 && (
        <motion.g initial={delay ? { opacity: 0 } : false} animate={{ opacity: 1 }} transition={{ delay }}>
          <text x={KEY_X - 70} y={178} fill={C.WHITE} fontSize={25}>
            {`Each one is cut into ${rows.d} smaller pieces.`}
          </text>
          <g transform={`translate(${KEY_X - 70},194)`}>
            <rect width={w} height={h} fill={colors.r} />
            {columns}
            {Array.from({ length: rows.d - 1 }, (_, i) => (
              <line key={i} x1={0} x2={MINI} y1={(i + 1) * h} y2={(i + 1) * h} {...line} />
            ))}
            {frame}
            <KeyText
              title="1 smaller piece"
              tex={`${solved ? fracTex({ n: 1, d: rows.d * cols.d }, colors.r) : "\\frac{1}{?}"}\\text{ of the square}`}
            />
          </g>
        </motion.g>
      )}
    </g>
  );
}

function KeyText({ title, tex }: { title: string; tex: string }) {
  return (
    <foreignObject x={MINI + 16} y={0} width={320} height={MINI}>
      <div className="fx-key">
        <span>{title}</span>
        <SvgTex>{`\\displaystyle = ${tex}`}</SvgTex>
      </div>
    </foreignObject>
  );
}
