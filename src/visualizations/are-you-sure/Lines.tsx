import { useRef, useState, type PointerEvent } from "react";
import { useStageSize } from "../../components/Stage";
import { C } from "../../theme/colors";
import { pointAt, turn } from "./regions";
import { S } from "./strings";

const W = S.lines;
/** The smallest angle between the lines, in degrees, so there's room for its label. */
const LEAST = 25;
const COLORS = { a: C.BLUE, b: C.PINK, c: C.BLUE, d: C.PINK } as const;
type Corner = keyof typeof COLORS;

/** The angle between two lines, from 0 to 180. */
const between = ([p, q]: readonly [number, number]) => turn(q - p) % 180;
const isOpen = (lines: readonly [number, number]) => between(lines) >= LEAST && between(lines) <= 180 - LEAST;

/** Two crossing lines to turn. Whole degrees, so the numbers shown always add up. */
export function LinesPart({ onDone }: { onDone: () => void }) {
  const { width, height, tall } = useStageSize();
  const [lines, setLines] = useState<readonly [number, number]>([18, 74]);
  /** How much of the reason is showing. */
  const [shown, setShown] = useState(0);
  const held = useRef<{ line: 0 | 1; end: 0 | 1 } | null>(null);
  const size = Math.max(
    230,
    Math.min(tall ? Math.min(width - 24, height * 0.48) : Math.min(width * 0.48, height - 90), 560),
  );
  const [mid, r] = [size / 2, size / 2 - 26];
  const at = (angle: number, far: number) => {
    const [x, y] = pointAt(angle);
    return [mid + far * x, mid - far * y] as const;
  };
  const turnTo = (line: 0 | 1, to: number) => {
    const next = (line ? [lines[0], turn(to)] : [turn(to), lines[1]]) as [number, number];
    if (isOpen(next)) setLines(next);
  };
  const [p] = lines;
  const wide = between(lines);
  // From p round to q's line, then on. a and c are across from each other, and so are b and d.
  const corners: Record<Corner, [from: number, by: number]> = {
    a: [p, wide],
    b: [p + wide, 180 - wide],
    c: [p + 180, wide],
    d: [p + 180 + wide, 180 - wide],
  };
  /** The angles each step talks about, and the straight line they fill. */
  const lit: readonly Corner[] = [[], ["a", "b"], ["b", "c"], ["a", "c"]][shown] as Corner[];
  const straight = shown === 1 ? 0 : shown === 2 ? 1 : null;

  const drag = (e: PointerEvent<SVGSVGElement>) => {
    if (!held.current) return;
    const box = e.currentTarget.getBoundingClientRect();
    const angle =
      (Math.atan2(box.top + box.height / 2 - e.clientY, e.clientX - box.left - box.width / 2) * 180) / Math.PI;
    turnTo(held.current.line, Math.round(angle) + (held.current.end ? 180 : 0));
  };
  const drop = () => (held.current = null);

  return (
    <>
      <div className="ays-board">
        <svg
          className="ays-lines"
          width={size}
          height={size}
          role="group"
          aria-label={W.picture(wide, 180 - wide)}
          onPointerMove={drag}
          onPointerUp={drop}
          onPointerCancel={drop}
        >
          {(Object.keys(corners) as Corner[]).map((k) => {
            const [from, by] = corners[k];
            const off = shown > 0 && !lit.includes(k);
            const far = r * 0.3;
            const [[x1, y1], [x2, y2]] = [at(from, far), at(from + by, far)];
            const [tx, ty] = at(from + by / 2, r * (by < 45 ? 0.62 : 0.52));
            const twice = k === "b" || k === "d";
            const arc = (radius: number) => {
              const [[ax, ay], [bx, by_]] = [at(from, radius), at(from + by, radius)];
              return `M${ax} ${ay}A${radius} ${radius} 0 0 0 ${bx} ${by_}`;
            };
            return (
              <g key={k} opacity={off ? 0.25 : 1}>
                <path
                  d={`M${mid} ${mid}L${x1} ${y1}A${far} ${far} 0 0 0 ${x2} ${y2}Z`}
                  fill={COLORS[k]}
                  fillOpacity={0.3}
                />
                <path d={arc(far)} fill="none" stroke={COLORS[k]} strokeWidth={3} />
                {/* Matching angles have the same number of arcs, so color isn't the only sign. */}
                {twice && <path d={arc(far - 7)} fill="none" stroke={COLORS[k]} strokeWidth={3} />}
                <text x={tx} y={ty}>
                  <tspan className="letter">{k}</tspan> = {by}°
                </text>
              </g>
            );
          })}
          {lines.map((angle, i) => {
            const [[x1, y1], [x2, y2]] = [at(angle, r), at(angle + 180, r)];
            const on = straight === i;
            return (
              <line
                key={i}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={on ? C.YELLOW : C.WHITE}
                strokeWidth={on ? 7 : 4}
                strokeLinecap="round"
              />
            );
          })}
          {([0, 1] as const).flatMap((line) =>
            ([0, 1] as const).map((end) => {
              const [x, y] = at(lines[line] + 180 * end, r);
              return (
                <g
                  key={`${line}${end}`}
                  className="ays-dot"
                  role="slider"
                  tabIndex={0}
                  aria-label={W.end(line ? "Second" : "First", end + 1)}
                  aria-valuemin={0}
                  aria-valuemax={360}
                  aria-valuenow={turn(lines[line] + 180 * end)}
                  onPointerDown={(e) => {
                    if (!e.isPrimary) return;
                    held.current = { line, end };
                    e.currentTarget.ownerSVGElement?.setPointerCapture(e.pointerId);
                  }}
                  onKeyDown={(e) => {
                    const by = { ArrowLeft: 2, ArrowUp: 2, ArrowRight: -2, ArrowDown: -2 }[e.key];
                    if (!by) return;
                    e.preventDefault();
                    turnTo(line, lines[line] + by);
                  }}
                >
                  <circle cx={x} cy={y} r={22} fill="transparent" />
                  <circle className="ring" cx={x} cy={y} r={15} />
                  <circle cx={x} cy={y} r={9} fill={C.YELLOW} stroke={C.BG} strokeWidth={2} />
                </g>
              );
            }),
          )}
        </svg>
      </div>
      <div className="ays-side">
        <p className="ays-question">{W.ask}</p>
        <p>{W.how}</p>
        <ol className="ays-why" aria-live="polite">
          {W.steps.slice(0, shown).map((s, i) => (
            <li key={i} className={i === shown - 1 ? "now" : ""}>
              {s}
            </li>
          ))}
        </ol>
        <div className="ays-row">
          <button
            type="button"
            className={shown < W.steps.length ? "primary" : ""}
            onClick={() => {
              const next = shown === W.steps.length ? 1 : shown + 1;
              setShown(next);
              if (next === W.steps.length) onDone();
            }}
          >
            {shown === 0 ? W.why : shown < W.steps.length ? W.more : W.again}
          </button>
        </div>
      </div>
    </>
  );
}
