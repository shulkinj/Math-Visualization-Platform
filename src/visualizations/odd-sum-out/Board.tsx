import { motion, MotionConfig } from "motion/react";
import { useEffect, useRef, type MouseEvent } from "react";
import { useSquares } from "../../components/puzzles";
import { useStageSize } from "../../components/Stage";
import { smooth } from "../../core/animation";
import { LAST_RADIUS, middles, noteAt, ring, ROW, ROW_SCALE, SHAPES, type Point } from "./layout";
import { isFull, LAST, make, show, type Draft, type Fact, type Sums } from "./logic";
import { S } from "./strings";
import type { BoardState, Phase } from "./useBoard";

const MOVE = { duration: 0.5, ease: smooth };
type Mark = "right" | "wrong" | null;

/** How big the board can be, and one number on it. */
function useSizes(groups: number, numbers: number) {
  const stage = useStageSize();
  const size = stage.tall
    ? Math.min(stage.width - 24, 470)
    : Math.min(stage.height - 24, stage.width * (groups === 1 ? 0.4 : 0.55), groups === 1 ? 380 : 640);
  const { radius, apart, edge } = SHAPES[numbers];
  // What's behind the groups may go into the margin on a small phone, but the numbers can't.
  const across = groups === 1 ? 2 * edge + 0.9 : 2 * (apart + (stage.tall ? radius + 0.5 : edge));
  return { size, unit: Math.max(44, Math.min(size / across, groups === 1 ? 84 : 78)) };
}

/** Groups of numbers in a diamond. Each becomes its answer, and four answers make one last diamond. */
export function Board({
  puzzle,
  board,
  marks = [],
  disabled = false,
  from,
  onFrom,
}: {
  puzzle: Sums;
  board: BoardState;
  marks?: readonly Mark[];
  /** Nothing can be changed. "groups" still leaves the last group open. */
  disabled?: boolean | "groups";
  /** Shows each number's distance from this one, and a click chooses another. */
  from?: number;
  onFrom?: (n: number) => void;
}) {
  const { groups, times } = puzzle;
  const { size, unit } = useSizes(groups.length, groups[0].length);
  const shape = SHAPES[groups[0].length];
  const at = middles(groups.length, shape.apart);
  const { facts, phases, gathered } = board;
  const last = facts[LAST];
  const lastPhase = phases[LAST];
  const px = ([x, y]: Point) => ({ x: x * unit, y: y * unit });

  return (
    <MotionConfig reducedMotion="user">
      <div className="os-diamonds" style={{ width: size, height: size, fontSize: unit }}>
        <motion.div
          className="os-back last"
          initial={false}
          animate={{ opacity: gathered ? 1 : 0, scale: gathered && lastPhase !== "done" ? 1 : 0.5, rotate: 45 }}
          transition={MOVE}
          style={{ width: `${(LAST_RADIUS + 0.95) * Math.SQRT2}em`, height: `${(LAST_RADIUS + 0.95) * Math.SQRT2}em` }}
        />
        {groups.map((numbers, g) => (
          <Ring
            key={g}
            g={g}
            numbers={numbers}
            draft={facts[g]}
            phase={phases[g]}
            middle={at[g]}
            unit={unit}
            times={!!times}
            from={from}
            disabled={disabled === true || board.gathering || (disabled === "groups" && !gathered)}
            last={
              gathered && last
                ? { draft: last, phase: lastPhase, numbers: board.numbersIn(LAST) as number[] }
                : undefined
            }
            onNumber={(place) => {
              if (from !== undefined) onFrom?.(numbers[place]);
              else if (gathered && lastPhase === "done") board.open(LAST);
              else if (gathered) board.click(LAST, g);
              else if (phases[g] === "done") board.open(g);
              else board.click(g, place);
            }}
          />
        ))}
        {gathered && last && (
          <Fact3
            draft={last}
            phase={lastPhase}
            numbers={board.numbersIn(LAST)}
            middle={[0, 0]}
            unit={unit}
            times={false}
          />
        )}
        {/* How each number was made. Clicking one opens its group again. */}
        {facts.map((fact, g) => {
          if (phases[g] !== "done" || !isFull(fact)) return null;
          const numbers = board.numbersIn(g);
          const isTimes = !!times && g !== LAST;
          const mark = marks[g] ?? null;
          const place: Point = g === LAST ? [0, 1.28] : noteAt(g, at[g], gathered, lastPhase === "done");
          const still = disabled === true || (disabled === "groups" && g !== LAST);
          return (
            <motion.button
              key={g}
              type="button"
              className={`os-note${mark ? ` ${mark}` : ""}`}
              initial={{ ...px(place), opacity: 0 }}
              animate={{ ...px(place), opacity: 1 }}
              transition={MOVE}
              transformTemplate={(_, made) => `translate(-50%, -50%) ${made}`}
              aria-label={S.note(g, numbers, fact, isTimes, mark, still)}
              aria-disabled={still}
              onClick={() => !still && board.open(g)}
            >
              {S.pair(numbers, fact, isTimes)}
              {mark === "wrong" &&
                fact[1] !== fact[2] &&
                ` = ${show(make(numbers[fact[1]], numbers[fact[2]], isTimes))}`}
            </motion.button>
          );
        })}
      </div>
    </MotionConfig>
  );
}

/** Where a number of a fact goes while the fact is being shown, and once it's simplified. */
function placeInFact(place: number, fact: Fact, phase: Phase) {
  const [made, a, b] = fact;
  if (phase === "done") return place === made ? { at: [0, 0] as Point, scale: 1.2, opacity: 1 } : GONE;
  // The answer waits above while what the two really make is shown.
  if (place === made)
    return phase === "off"
      ? { at: [0, -1.05] as Point, scale: 1, opacity: 1 }
      : { at: ROW[2], scale: ROW_SCALE, opacity: 1 };
  if (place === a) return { at: ROW[0], scale: ROW_SCALE, opacity: 1 };
  if (place === b) return { at: ROW[1], scale: ROW_SCALE, opacity: 1 };
  return { ...GONE, scale: 0.8 };
}
const GONE = { at: [0, 0] as Point, scale: 0.3, opacity: 0 };

interface LastGroup {
  draft: Draft;
  phase: Phase;
  numbers: readonly number[];
}

/** One group's numbers. Each keeps its own button from the ring to the fact, and on into the last group. */
function Ring({
  g,
  numbers,
  draft,
  phase,
  middle,
  unit,
  times,
  from,
  disabled,
  last,
  onNumber,
}: {
  g: number;
  numbers: readonly number[];
  draft: Draft;
  phase: Phase;
  middle: Point;
  unit: number;
  times: boolean;
  from?: number;
  disabled: boolean;
  /** The last group, once this group's answer is part of it. */
  last?: LastGroup;
  onNumber: (place: number) => void;
}) {
  const { radius, edge } = SHAPES[numbers.length];
  const open = ring(numbers.length, from === undefined ? radius : radius * 1.25);
  const { squareProps } = useSquares({ cols: numbers.length, count: numbers.length });
  const root = useRef<HTMLDivElement>(null);
  const done = phase === "done";

  // The number that was clicked last has gone into the answer, so the keyboard goes there too.
  useEffect(() => {
    const now = document.activeElement;
    if (done && now && root.current?.contains(now)) root.current.querySelector<HTMLElement>(".os-number.here")?.focus();
  }, [done]);

  const busy = phase === "joining" || phase === "off" || (last && last.phase === "joining") || last?.phase === "off";
  return (
    <div className="os-group" role="group" aria-label={S.group(g)} ref={root}>
      <motion.div
        className={`os-back${numbers.length === 4 ? "" : " round"}`}
        initial={false}
        animate={{
          x: middle[0] * unit,
          y: middle[1] * unit,
          // A turned circle looks the same, but its corners would make the page scroll.
          rotate: numbers.length === 4 ? 45 : 0,
          opacity: last ? 0 : 1,
          scale: last ? 0.2 : done ? 0.5 : 1,
        }}
        transition={MOVE}
        style={
          numbers.length === 4
            ? { width: `${edge * Math.SQRT2}em`, height: `${edge * Math.SQRT2}em` }
            : { width: `${edge * 2}em`, height: `${edge * 2}em` }
        }
      />
      {numbers.map((n, i) => {
        const full = isFull(draft) && phase !== "open";
        const inGroup = full ? placeInFact(i, draft, phase) : { at: open[i], scale: 1, opacity: 1 };
        const isAnswer = done && draft[0] === i;
        let { at, scale, opacity } = inGroup;
        let center = middle;
        let role = draft[0] === i ? "made" : draft.includes(i) ? "part" : "";
        if (last && isAnswer) {
          center = [0, 0];
          role = last.draft[0] === g ? "made" : last.draft.includes(g) ? "part" : "";
          const lastFull = isFull(last.draft) && last.phase !== "open";
          ({ at, scale, opacity } = lastFull
            ? placeInFact(g, last.draft as Fact, last.phase)
            : { at: ring(4, LAST_RADIUS)[g], scale: 1.12, opacity: 1 });
          if (last.phase === "done" && last.draft[0] === g) scale = 1.5;
        }
        const here = opacity > 0 && (!done || isAnswer);
        const away = from === undefined || n === from ? null : Math.abs(n - from);
        const still = disabled || !!busy;
        return (
          <motion.button
            key={i}
            type="button"
            {...squareProps(i)}
            {...(done && { tabIndex: isAnswer && here ? 0 : -1 })}
            className={`os-number ${role}${here ? " here" : ""}${n === from ? " made" : ""}${last?.phase === "done" && here ? " final" : ""}`}
            initial={false}
            animate={{ x: (center[0] + at[0]) * unit, y: (center[1] + at[1]) * unit, scale, opacity }}
            transition={MOVE}
            aria-hidden={!here}
            aria-disabled={still || !here}
            aria-label={[
              show(n),
              ...(role ? [S.used[role === "made" ? 0 : 1]] : []),
              ...(away !== null ? [S.away(away, from!)] : []),
            ].join(", ")}
            onClick={(e: MouseEvent) => {
              // The second click of a double click isn't choosing the same number twice.
              if (e.detail < 2 && !still && here) onNumber(i);
            }}
          >
            <span>{show(n)}</span>
            {away !== null && (
              <span className="os-away" aria-hidden="true">
                {S.awayShort(away)}
              </span>
            )}
          </motion.button>
        );
      })}
      {!last && <Fact3 draft={draft} phase={phase} numbers={numbers} middle={middle} unit={unit} times={times} />}
    </div>
  );
}

/** What a fact needs besides its three numbers: the signs, a number used twice, and what the two really make. */
function Fact3({
  draft,
  phase,
  numbers,
  middle,
  unit,
  times,
}: {
  draft: Draft;
  phase: Phase;
  numbers: readonly number[];
  middle: Point;
  unit: number;
  times: boolean;
}) {
  if (!isFull(draft) || (phase !== "joining" && phase !== "off")) return null;
  const [, a, b] = draft;
  const between = (ROW[1][0] - ROW[0][0]) / 2;
  const put = (x: number, delay: number, className: string, text: string) => (
    <motion.span
      key={className + x}
      className={className}
      initial={{ x: (middle[0] + x) * unit, y: middle[1] * unit, opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2, delay }}
      aria-hidden="true"
    >
      {text}
    </motion.span>
  );
  return (
    <>
      {put(-between, 0.4, "os-sign", times ? "×" : "+")}
      {put(between, 0.4, "os-sign", "=")}
      {a === b && put(ROW[1][0], 0.2, "os-extra part", show(numbers[b]))}
      {phase === "off" && put(ROW[2][0], 0.6, "os-extra off", show(make(numbers[a], numbers[b], times)))}
    </>
  );
}
