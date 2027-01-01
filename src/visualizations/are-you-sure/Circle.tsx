import { useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { useStageSize } from "../../components/Stage";
import { WhyButton } from "../../components/why";
import { C, MANIM } from "../../theme/colors";
import {
  addDot,
  areaOf,
  crossingsFor,
  linesFor,
  linesOf,
  middleOf,
  MOST_DOTS,
  moveDot,
  nudgeDot,
  pointAt,
  regionsOf,
  turn,
} from "./regions";
import { Reason } from "../../components/learn/Reason";
import { S } from "./strings";

const W = S.circle;
const FILLS = [C.BLUE, C.PURPLE, C.TEAL, C.PINK, MANIM.BLUE_D, MANIM.PURPLE_D];
const COUNT_MS = 90;
/** Numbers smaller than this can't be read, in pixels. */
const LEAST_TEXT = 10;
const FIRST_GUESS = 16;

/** Dots on a circle, a guess, and the surprise. */
export function CirclePart({ onDone }: { onDone: () => void }) {
  const [dots, setDots] = useState<readonly number[]>(() => addDot([]));
  /** How many regions have been counted so far. */
  const [counted, setCounted] = useState(1);
  const [guess, setGuess] = useState(FIRST_GUESS);
  const [locked, setLocked] = useState(false);
  /** What each number of dots came to, once it was counted. */
  const [found, setFound] = useState<readonly number[]>([1]);
  /** How much of the reason for 31 is showing. */
  const [why, setWhy] = useState(0);
  const still = useReducedMotion();
  const regions = useMemo(
    () =>
      regionsOf(dots)
        .map((shape) => ({ shape, middle: middleOf(shape), area: areaOf(shape) }))
        // Around the circle, so the counting is easy to follow.
        .sort((a, b) => Math.atan2(a.middle[0], a.middle[1]) - Math.atan2(b.middle[0], b.middle[1])),
    [dots],
  );
  const total = regions.length;
  const counting = counted < total;

  useEffect(() => {
    if (!counting) return;
    const next = still ? total : counted + 1;
    const t = window.setTimeout(
      () => {
        setCounted(next);
        if (next < total) return;
        setFound((f) => [...f, total]);
        if (dots.length === MOST_DOTS) onDone();
      },
      still ? 0 : COUNT_MS,
    );
    return () => window.clearTimeout(t);
  }, [counting, counted, still, total, dots.length, onDone]);

  const add = () => {
    setDots(addDot(dots));
    setCounted(0);
  };
  const restart = () => {
    setDots(addDot([]));
    setCounted(1);
    setFound([1]);
    setLocked(false);
    setGuess(FIRST_GUESS);
    setWhy(0);
  };
  const finished = found.length === MOST_DOTS;
  const guessing = found.length === MOST_DOTS - 1 && !locked && !counting;

  return (
    <>
      <div className="ays-board">
        <CircleFigure
          dots={dots}
          regions={regions}
          counted={counted}
          onMove={counting ? undefined : (next) => setDots(next)}
        />
      </div>
      <div className="ays-side">
        <p className="ays-question">{W.ask}</p>
        {!finished && <p>{W.how}</p>}
        <table className="ays-table">
          <tbody>
            <tr>
              <th scope="row">{W.dots}</th>
              {Array.from({ length: MOST_DOTS }, (_, i) => (
                <td key={i} className={i === dots.length - 1 ? "now" : ""}>
                  {i + 1}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row">{W.regions}</th>
              {Array.from({ length: MOST_DOTS }, (_, i) => (
                <td key={i} className={i === dots.length - 1 ? "now" : ""}>
                  {found[i] ?? "?"}
                </td>
              ))}
            </tr>
            {why > 0 &&
              ([linesFor, crossingsFor] as const).map((count, row) => (
                <tr key={row}>
                  <th scope="row">{row ? W.crossings : W.lines}</th>
                  {Array.from({ length: MOST_DOTS }, (_, i) => (
                    <td key={i} className={i === dots.length - 1 ? "now" : ""}>
                      {count(i + 1)}
                    </td>
                  ))}
                </tr>
              ))}
          </tbody>
        </table>
        {guessing && (
          <div className="ays-row" role="group" aria-label={W.guess}>
            <span>{W.guess}</span>
            <WhyButton aria-label={W.less} why={guess <= 1 && W.least} onClick={() => setGuess(guess - 1)}>
              −
            </WhyButton>
            <output className="ays-number">{guess}</output>
            <WhyButton aria-label={W.more} why={guess >= 99 && W.most} onClick={() => setGuess(guess + 1)}>
              +
            </WhyButton>
            <button type="button" className="primary" onClick={() => setLocked(true)}>
              {W.lock}
            </button>
          </div>
        )}
        <div role="status">
          {finished ? (
            <>
              <p className="pz-said hint-tone">{W.result(total, locked ? guess : null)}</p>
              {why === 0 && (
                <>
                  <p className="ays-after">{W.surprise}</p>
                  <p className="ays-after">{W.drag}</p>
                </>
              )}
            </>
          ) : counting ? (
            <p aria-hidden="true">{W.counting(counted)}</p>
          ) : (
            locked && <p>{W.locked(guess)}</p>
          )}
        </div>
        {finished && <Reason steps={W.steps} shown={why} words={S.reason} onShow={setWhy} />}
        <div className="ays-row">
          {!finished && !guessing && (
            <button type="button" className="primary" disabled={counting} onClick={add}>
              {W.add}
            </button>
          )}
          {dots.length > 1 && (
            <button type="button" onClick={restart}>
              {W.restart}
            </button>
          )}
        </div>
      </div>
    </>
  );
}

interface FigureProps {
  dots: readonly number[];
  regions: readonly {
    shape: readonly (readonly [number, number])[];
    middle: readonly [number, number];
    area: number;
  }[];
  counted: number;
  onMove?: (dots: readonly number[]) => void;
}

function CircleFigure({ dots, regions, counted, onMove }: FigureProps) {
  const { width, height, tall } = useStageSize();
  const size = Math.max(
    230,
    Math.min(tall ? Math.min(width - 24, height * 0.5) : Math.min(width * 0.48, height - 90), 620),
  );
  const r = size / 2 - 24;
  const held = useRef<number | null>(null);
  const at = ([x, y]: readonly [number, number]) => [size / 2 + r * x, size / 2 - r * y] as const;
  const path = (shape: FigureProps["regions"][number]["shape"]) => shape.map((p) => at(p).join(",")).join(" ");

  const drag = (e: PointerEvent<SVGSVGElement>) => {
    if (held.current === null) return;
    const box = e.currentTarget.getBoundingClientRect();
    const a = Math.atan2(box.top + box.height / 2 - e.clientY, e.clientX - box.left - box.width / 2);
    onMove?.(moveDot(dots, held.current, (a * 180) / Math.PI));
  };
  const drop = () => (held.current = null);

  return (
    <svg
      className="ays-circle"
      width={size}
      height={size}
      role="group"
      aria-label={S.circle.picture(dots.length, regions.length)}
      onPointerMove={drag}
      onPointerUp={drop}
      onPointerCancel={drop}
    >
      <circle cx={size / 2} cy={size / 2} r={r} fill="var(--panel)" />
      {regions.slice(0, counted).map(({ shape }, i) => (
        <polygon key={i} points={path(shape)} fill={FILLS[i % FILLS.length]} fillOpacity={0.42} />
      ))}
      {linesOf(dots).map(([a, b], i) => {
        const [[x1, y1], [x2, y2]] = [at(a), at(b)];
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={C.WHITE} strokeWidth={1.8} />;
      })}
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={C.WHITE} strokeWidth={3} />
      {regions.slice(0, counted).map(({ middle, area }, i) => {
        const text = Math.min(17, Math.sqrt(area) * r * 0.34);
        const [x, y] = at(middle);
        return (
          text >= LEAST_TEXT && (
            <text key={i} x={x} y={y + text * 0.36} fontSize={text} aria-hidden="true">
              {i + 1}
            </text>
          )
        );
      })}
      {dots.map((a, i) => {
        const [x, y] = at(pointAt(a));
        return (
          <g
            key={i}
            className="ays-dot"
            role="slider"
            tabIndex={0}
            aria-label={S.circle.dot(i)}
            aria-valuemin={0}
            aria-valuemax={360}
            aria-valuenow={Math.round(turn(a))}
            aria-disabled={!onMove}
            onPointerDown={(e) => {
              if (!onMove || !e.isPrimary) return;
              held.current = i;
              e.currentTarget.ownerSVGElement?.setPointerCapture(e.pointerId);
            }}
            onKeyDown={(e) => {
              const way = { ArrowLeft: 1, ArrowUp: 1, ArrowRight: -1, ArrowDown: -1 }[e.key];
              if (!way) return;
              e.preventDefault();
              onMove?.(nudgeDot(dots, i, way as 1 | -1));
            }}
          >
            <circle cx={x} cy={y} r={22} fill="transparent" />
            <circle className="ring" cx={x} cy={y} r={14} />
            <circle cx={x} cy={y} r={8} fill={C.YELLOW} stroke={C.BG} strokeWidth={2} />
          </g>
        );
      })}
    </svg>
  );
}
