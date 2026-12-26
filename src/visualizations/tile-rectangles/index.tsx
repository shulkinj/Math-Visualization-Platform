import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Stage, useStageFont, useStageSize } from "../../components/Stage";
import { Tex } from "../../components/Tex";
import { TileBoard, useTileBoard } from "../../components/tiles";
import { smooth } from "../../core/animation";
import { defineVisualization } from "../../core/defineVisualization";
import {
  analyze,
  countsEqual,
  countTiles,
  findRectangles,
  L,
  P,
  withDisplay,
  X_TILES,
  type Counts,
  type Len,
  type Rectangle,
  type TileLevel,
} from "../../core/tiles";
import type { VisualizationProps } from "../../core/types";
import { C } from "../../theme/colors";
import {
  BUILT_IN,
  frameLabel,
  LIMITS,
  levelFrom,
  orientFrame,
  poolLabel,
  readExamples,
  type FrameExample,
  type PoolExample,
} from "./examples";
import { FactorArrows } from "./FactorArrows";
import { Walkthrough } from "./WalkthroughPanel";
import { walkthrough } from "./walkthrough";
import { LEVELS } from "./levels";
import meta from "./meta";
import "./styles.css";

const MODES = ["explore", "challenge", "multiply"] as const;
/** The most challenge levels: the built-in ones, or a teacher's own examples. */
const MAX_LEVELS = 20;
type Mode = (typeof MODES)[number];

const params = {
  mode: {
    type: "select",
    label: "Mode",
    default: "explore",
    options: MODES,
    optionLabels: { explore: "Explore", challenge: "Challenge", multiply: "Multiply" },
  },
  xLength: {
    type: "number",
    label: "Length of x",
    tex: "\\text{Length of } x",
    default: X_TILES.display.x,
    min: 4.2,
    max: 5.8,
    step: 0.1,
    teacherOnly: true,
    hint: "Stretch or shrink every x and x² tile, measured in 1-tiles. A real rectangle stays whole; one that only looked right comes apart.",
  },
  a: { type: "number", label: "x² tiles", tex: "x^2 \\text{ tiles}", default: 1, min: 0, max: 2, step: 1 },
  b: { type: "number", label: "x tiles", tex: "x \\text{ tiles}", default: 5, min: 0, max: 12, step: 1 },
  c: { type: "number", label: "1 tiles", tex: "1 \\text{ tiles}", default: 6, min: 0, max: 16, step: 1 },
  level: { type: "number", label: "Challenge level", default: 1, min: 1, max: MAX_LEVELS, step: 1 },
  pa: { type: "number", label: "Multiply: x's in the first side", default: 1, min: 0, max: LIMITS.pa, step: 1 },
  p: { type: "number", label: "Multiply: 1s in the first side", default: 2, min: 0, max: LIMITS.p, step: 1 },
  qa: { type: "number", label: "Multiply: x's in the second side", default: 1, min: 0, max: LIMITS.qa, step: 1 },
  q: { type: "number", label: "Multiply: 1s in the second side", default: 3, min: 0, max: LIMITS.q, step: 1 },
  examples: {
    type: "text",
    label: "Your own examples",
    default: "",
    hint: "Separate them with semicolons. Sums like x^2+5x+6 are used in Explore and become the Challenge levels; products like (2x+1)(x+3) are used in Multiply. They replace the built-in ones and travel with the share link.",
  },
  showDimensions: { type: "boolean", label: "Label tile sides", default: false },
  showAreaModel: { type: "boolean", label: "Show the area model", default: false },
} as const;

type Props = VisualizationProps<typeof params>;

const SYS = X_TILES;
/** Colours for the two factors and the sides they measure: across the top, and down the left. */
const SIDE = { w: C.PINK, h: C.ORANGE };
const B = SYS.basis;
const int = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(Number.isFinite(v) ? v : lo)));
const side = (x: number, c: number) => L.len({ x, "1": c });
const isThin = (r: Rectangle) => L.equal(r.h, L.len({ "1": 1 })) || L.equal(r.w, L.len({ "1": 1 }));

interface PatternRow {
  key: string;
  w: Len;
  h: Len;
  counts: Counts;
}

function TileRectangles(props: Props) {
  const { params: v } = props;
  const mode: Mode = MODES.includes(v.mode) ? v.mode : "explore";
  const a = int(v.a, 0, LIMITS.a);
  const b = int(v.b, 0, LIMITS.b);
  const c = int(v.c, 0, LIMITS.c);
  const pa = int(v.pa, 0, LIMITS.pa);
  const qa = int(v.qa, 0, LIMITS.qa);
  // A side can't be empty: (0x + 0) becomes 1.
  const p = int(v.p, pa ? 0 : 1, LIMITS.p);
  const q = int(v.q, qa ? 0 : 1, LIMITS.q);

  // A teacher's own examples replace the built-in ones, mode by mode.
  const custom = useMemo(() => readExamples(v.examples ?? ""), [v.examples]);
  const levels: TileLevel[] = useMemo(
    () =>
      custom.pools.length
        ? custom.pools.slice(0, MAX_LEVELS).map((e) => levelFrom({ x2: e.a, x: e.b, "1": e.c }))
        : LEVELS,
    [custom],
  );
  const level = int(v.level, 1, levels.length);

  // Transient, kept across puzzles: which levels are done, and the multiply pattern table.
  const [doneLevels, setDoneLevels] = useState<Set<number>>(() => new Set());
  const [patterns, setPatterns] = useState<PatternRow[]>([]);

  // Stable callbacks that return the same state when nothing changes, so the puzzle's effects can't loop.
  const onLevelDone = useCallback((n: number) => setDoneLevels((s) => (s.has(n) ? s : new Set(s).add(n))), []);
  const onPattern = useCallback(
    (row: PatternRow) => setPatterns((rows) => (rows.some((r) => r.key === row.key) ? rows : [...rows, row])),
    [],
  );

  const pool = useMemo<Counts | null>(
    () => (mode === "explore" ? { x2: a, x: b, "1": c } : mode === "challenge" ? levels[level - 1].counts : null),
    [mode, a, b, c, levels, level],
  );
  const frame = useMemo(
    () => (mode === "multiply" ? orientFrame(side(pa, p), side(qa, q)) : null),
    [mode, pa, p, qa, q],
  );

  const key =
    mode === "explore"
      ? `e${a},${b},${c}`
      : mode === "challenge"
        ? `c${level}:${v.examples ?? ""}`
        : `m${pa},${p},${qa},${q}`;
  return (
    <Stage>
      <MotionConfig reducedMotion="user">
        <Puzzle
          key={key}
          {...props}
          boardMode={mode}
          level={level}
          levels={levels}
          pool={pool}
          frame={frame}
          frameKey={`${pa},${p},${qa},${q}`}
          poolExamples={custom.pools.length ? custom.pools : BUILT_IN.pools}
          frameExamples={custom.frames.length ? custom.frames : BUILT_IN.frames}
          current={{ a, b, c, pa, p, qa, q }}
          problems={custom.problems}
          doneLevels={doneLevels}
          onLevelDone={onLevelDone}
          patterns={patterns}
          onPattern={onPattern}
        />
      </MotionConfig>
    </Stage>
  );
}

interface PuzzleProps extends Props {
  boardMode: Mode;
  level: number;
  levels: TileLevel[];
  /** Tiles to use, or null for an unlimited tray (multiply mode). */
  pool: Counts | null;
  frame: { w: Len; h: Len } | null;
  /** Identifies the frame, for the pattern table. */
  frameKey: string;
  poolExamples: PoolExample[];
  frameExamples: FrameExample[];
  current: { a: number; b: number; c: number; pa: number; p: number; qa: number; q: number };
  problems: { src: string; error: string }[];
  doneLevels: ReadonlySet<number>;
  onLevelDone: (level: number) => void;
  patterns: PatternRow[];
  onPattern: (row: PatternRow) => void;
}

function Puzzle({
  params: v,
  setParam,
  isLocked,
  mode: viewMode,
  boardMode: mode,
  level,
  levels,
  pool,
  frame,
  frameKey,
  poolExamples,
  frameExamples,
  current,
  problems,
  doneLevels,
  onLevelDone,
  patterns,
  onPattern,
}: PuzzleProps) {
  const { tall } = useStageSize();
  const font = useStageFont(38, 11);
  /** How big tiles are drawn, which changes when an upright board is zoomed. */
  const [scale, setScale] = useState(1);
  // Same tiles, drawn with a longer or shorter x. Everything placed is symbolic, so it all moves together.
  const xLength = v.xLength;
  const system = useMemo(() => withDisplay(SYS, { x: xLength }), [xLength]);
  const rootRef = useRef<HTMLDivElement>(null);
  const board = useTileBoard();
  const [hintStep, setHintStep] = useState(0);
  const [verdict, setVerdict] = useState<"right" | "wrong" | null>(null);
  /** Tile kinds the walkthrough is pointing at. */
  const [walkGlow, setWalkGlow] = useState<string[] | undefined>(undefined);
  const [lastTiles, setLastTiles] = useState(board.tiles);

  // A "keep looking" verdict goes away as soon as the student moves something.
  if (lastTiles !== board.tiles) {
    setLastTiles(board.tiles);
    if (verdict === "wrong") setVerdict(null);
  }

  const analysis = useMemo(() => analyze(board.tiles, system), [board.tiles, system]);
  const placed = countTiles(board.tiles);
  const maxCoef = pool ? Math.max(6, ...Object.values(pool)) : 6;
  const solutions = useMemo(() => (pool ? findRectangles(pool, SYS, maxCoef) : []), [pool, maxCoef]);
  const best = solutions.find((r) => !isThin(r)) ?? solutions[0] ?? null;
  const bbox = analysis.bbox;

  const usedAll = pool !== null && board.tiles.length > 0 && countsEqual(placed, pool);
  const solved = pool !== null && analysis.isRectangle && usedAll;
  const filled =
    frame !== null &&
    analysis.isRectangle &&
    bbox !== null &&
    L.isZero(bbox.x) &&
    L.isZero(bbox.y) &&
    L.equal(bbox.w, frame.w) &&
    L.equal(bbox.h, frame.h);

  useEffect(() => {
    if (mode === "challenge" && (solved || verdict === "right")) onLevelDone(level);
  }, [mode, solved, verdict, level, onLevelDone]);
  useEffect(() => {
    if (filled && frame) onPattern({ key: frameKey, w: frame.w, h: frame.h, counts: placed });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filled]);

  const polyTex = pool ? P.toTex(P.fromCounts(pool, SYS), B) : "";
  const thinOnly = solved && bbox !== null && isThin(bbox) && solutions.some((r) => !isThin(r));

  // ---- What to say ----
  const yellow = (t: string) => `\\color{${C.YELLOW}}{${t}}`;
  /** The two factors, each in its side's colour, marked so FactorArrows can find them. */
  const factors = (w: Len, h: Len) => {
    const tex = (l: Len) => (L.termCount(l) > 1 ? `(${L.toTex(l, B)})` : L.toTex(l, B));
    return (
      <span className="tr-factors">
        <span data-factor="w" style={{ color: SIDE.w }}>
          <Tex>{tex(w)}</Tex>
        </span>
        {L.termCount(w) === 1 && L.termCount(h) === 1 && <Tex>{"\\cdot"}</Tex>}
        <span data-factor="h" style={{ color: SIDE.h }}>
          <Tex>{tex(h)}</Tex>
        </span>
      </span>
    );
  };
  const headline =
    solved && bbox ? (
      <>
        <Tex>{`${polyTex} =`}</Tex> {factors(bbox.w, bbox.h)}
      </>
    ) : frame ? (
      <>
        {factors(frame.w, frame.h)}{" "}
        <Tex>{`= ${filled ? yellow(P.toTex(P.multiply(frame.w, frame.h), B)) : "\\;?"}`}</Tex>
      </>
    ) : (
      <Tex>{polyTex}</Tex>
    );
  let message: React.ReactNode;
  let tone: "plain" | "good" | "warn" = "plain";
  if (pool && !board.tiles.length && pool && Object.values(pool).every((n) => !n)) {
    message = "The pool is empty. Add some tiles with the controls.";
  } else if (solved && bbox) {
    tone = "good";
    message = thinOnly
      ? "A rectangle! But only 1 tile thick. Is there a fatter one?"
      : "Every tile used, no gaps, no overlaps. Each factor is the length of one side: the pink one across the top, the orange one down the side.";
  } else if (filled && frame) {
    tone = "good";
    const area = P.multiply(frame.w, frame.h);
    const n = (k: number, what: string) => `${k} ${what}${k === 1 ? "" : "s"}`;
    message = `${n(area["x*x"] ?? 0, "x²-tile")}, ${n(area.x ?? 0, "x-tile")} and ${n(area[""] ?? 0, "1-tile")}. Try another frame: what's the pattern?`;
  } else if (verdict === "right") {
    tone = "good";
    message =
      pool && (pool.x2 ?? 0) === 1
        ? `You're right: it can't be done. The 1-tiles would have to fill a corner block whose sides add up to ${pool.x ?? 0} (the x-tiles) and multiply to ${pool["1"] ?? 0}. No two whole numbers do both.`
        : "You're right: no rectangle uses exactly these tiles.";
  } else if (verdict === "wrong") {
    tone = "warn";
    message = "Keep looking. There is a way!";
  } else if (analysis.overlaps.length) {
    tone = "warn";
    message = "Some tiles overlap.";
  } else if (analysis.ambiguous) {
    tone = "warn";
    message = `These edges only match because x happens to be drawn ${+xLength.toFixed(1)} units long. Look for x-tiles lying down that should stand up (or the other way round), or 1-tiles lined up along an x.`;
  } else if (analysis.isRectangle && pool && !usedAll && board.tiles.length > 1) {
    message = "That's a rectangle, but some tiles are still in the tray. Use them all.";
  } else if (mode === "challenge") {
    message = levels[level - 1].note;
  } else if (mode === "multiply") {
    message = "Fill the dashed frame exactly. How many of each tile does it take?";
  } else {
    message = "Make one rectangle using every tile.";
  }

  // ---- Hints (explore and challenge) ----
  let hintText: string | null = null;
  if (hintStep >= 1 && pool) {
    hintText =
      (pool.x2 ?? 0) > 0
        ? "Start with the biggest tile: put the x² in the corner. Everything else has to line up with its edges."
        : "Start with the x-tiles: stand them side by side. How tall is the strip they make?";
  }
  if (hintStep >= 2 && pool) {
    hintText =
      (pool.x2 ?? 0) === 1
        ? `The x-tiles make two strips along the x²'s edges. The 1-tiles fill the corner between them, so that block must be as wide as one strip and as tall as the other. Its sides add up to ${pool.x ?? 0}, and it holds ${pool["1"] ?? 0} tiles.`
        : "Each strip of x-tiles has to be exactly as wide as the block of 1-tiles next to it. Try matching them up.";
  }
  if (hintStep >= 3) {
    hintText = best
      ? "Here's the outline of one answer. Fill it in."
      : "You've seen all the hints. If you've tried everything, maybe it really can't be done…";
  }
  const showHints = pool !== null && !solved && verdict !== "right";

  // ---- Layout ----
  /** For an upright board: the frame or a rectangle of this many tiles, with elbow room. */
  const roomFor = useMemo(() => {
    const at = { x: xLength, "1": 1 };
    if (frame) return { w: L.evaluate(frame.w, at) + 1.5, h: L.evaluate(frame.h, at) + 1.5 };
    const area = (pool?.x2 ?? 0) * xLength ** 2 + (pool?.x ?? 0) * xLength + (pool?.["1"] ?? 0);
    const side = Math.max(xLength * 2, Math.sqrt(area) * 1.35);
    return {
      w: Math.max(side, best ? L.evaluate(best.w, at) + 1 : 0),
      h: Math.max(side, best ? L.evaluate(best.h, at) + 1 : 0),
    };
  }, [frame, pool, best, xLength]);
  const nextLevel = mode === "challenge" && level < levels.length && !isLocked("level") ? level + 1 : null;
  const poolLocked = isLocked("a") || isLocked("b") || isLocked("c");
  const frameLocked = isLocked("pa") || isLocked("p") || isLocked("qa") || isLocked("q");
  const poolIndex = poolExamples.findIndex((e) => e.a === current.a && e.b === current.b && e.c === current.c);
  const frameIndex = frameExamples.findIndex(
    (e) => e.pa === current.pa && e.p === current.p && e.qa === current.qa && e.q === current.q,
  );
  const finished = solved || verdict === "right";
  const walkSteps = useMemo(
    () => (mode === "challenge" ? walkthrough(levels[level - 1], level) : []),
    [mode, levels, level],
  );
  const showWalk = mode === "challenge" && finished && walkSteps.length > 0;

  // ---- On an upright phone, hints, questions and the table slide over the board, and fold away ----
  const hintShown = showHints && hintText !== null;
  const showTable = mode === "multiply" && patterns.length > 0;
  const showProblems = viewMode === "teacher" && problems.length > 0;
  const sheetName = showWalk
    ? "questions"
    : hintShown
      ? "hint"
      : showTable
        ? "table"
        : showProblems
          ? "skipped examples"
          : null;
  /** Null until it's been opened or folded. The table waits to be asked for, so it doesn't cover a finished frame. */
  const [sheet, setSheet] = useState<boolean | null>(null);
  const sheetOpen = !tall || (sheet ?? !showTable);
  // Folding away a hint shouldn't also fold away the questions that come after solving it.
  const [wasFinished, setWasFinished] = useState(finished);
  if (wasFinished !== finished) {
    setWasFinished(finished);
    setSheet(null);
  }

  return (
    <div className="tr-root" ref={rootRef} style={{ fontSize: font }}>
      <div className="tr-board">
        <TileBoard
          system={system}
          tiles={board.tiles}
          onChange={board.set}
          pool={pool ?? "unlimited"}
          frame={frame}
          outline={hintStep >= 3 && best && !solved ? best : null}
          showDimensions={v.showDimensions}
          showAreaModel={v.showAreaModel}
          highlight={walkGlow ?? (hintStep === 1 ? [(pool?.x2 ?? 0) > 0 ? "x2" : "x"] : undefined)}
          reveal={solved}
          labelFrame={mode === "multiply"}
          sideColors={SIDE}
          tall={tall}
          roomFor={roomFor}
          onRescale={setScale}
          ariaLabel="Algebra tile board"
        />
      </div>
      {solved && bbox && (
        <FactorArrows
          key={`${L.toTex(bbox.w)}|${L.toTex(bbox.h)}`}
          rootRef={rootRef}
          colors={SIDE}
          layoutKey={`${xLength}:${scale}`}
        />
      )}

      <div className="tr-top">
        <div className="tr-row">
          {!isLocked("mode") && (
            <div className="tr-tabs" role="tablist" aria-label="Mode">
              {MODES.map((m) => (
                <button
                  key={m}
                  role="tab"
                  aria-selected={m === mode}
                  className={m === mode ? "active" : undefined}
                  onClick={() => setParam("mode", m)}
                >
                  {params.mode.optionLabels[m]}
                </button>
              ))}
            </div>
          )}
          {mode === "challenge" && !isLocked("level") && (
            <div className="tr-levels" role="group" aria-label="Levels">
              {levels.map((l, i) => (
                <button
                  key={i}
                  className={`tr-level${i + 1 === level ? " active" : ""}${doneLevels.has(i + 1) ? " done" : ""}`}
                  title={l.note}
                  onClick={() => setParam("level", i + 1)}
                >
                  {i + 1}
                </button>
              ))}
            </div>
          )}
          {mode === "explore" && !poolLocked && (
            <select
              className="tr-examples"
              aria-label="Examples"
              value={poolIndex}
              onChange={(e) => {
                const ex = poolExamples[Number(e.target.value)];
                if (!ex) return;
                setParam("a", ex.a);
                setParam("b", ex.b);
                setParam("c", ex.c);
              }}
            >
              {poolIndex < 0 && <option value={-1}>{poolLabel(current.a, current.b, current.c)}</option>}
              {poolExamples.map((ex, i) => (
                <option key={i} value={i}>
                  {ex.label}
                </option>
              ))}
            </select>
          )}
          {mode === "multiply" && !frameLocked && (
            <select
              className="tr-examples"
              aria-label="Examples"
              value={frameIndex}
              onChange={(e) => {
                const ex = frameExamples[Number(e.target.value)];
                if (!ex) return;
                setParam("pa", ex.pa);
                setParam("p", ex.p);
                setParam("qa", ex.qa);
                setParam("q", ex.q);
              }}
            >
              {frameIndex < 0 && <option value={-1}>{frameLabel(current)}</option>}
              {frameExamples.map((ex, i) => (
                <option key={i} value={i}>
                  {ex.label}
                </option>
              ))}
            </select>
          )}
          <span className="tr-spacer" />
          <button disabled={!board.canUndo} onClick={board.undo}>
            Undo
          </button>
          <button disabled={!board.canRedo} onClick={board.redo}>
            Redo
          </button>
          <button disabled={!board.tiles.length} onClick={board.clear}>
            Clear
          </button>
        </div>
        <div className="tr-row tr-status">
          <span className="tr-poly">{headline}</span>
          <div className="tr-say">
            <AnimatePresence mode="wait">
              <motion.span
                key={typeof message === "string" ? message : `${tone}-${solved}-${filled}`}
                className={`tr-message ${tone}`}
                aria-live="polite"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.3, ease: smooth }}
              >
                {message}
              </motion.span>
            </AnimatePresence>
          </div>
        </div>
      </div>

      <div className={`tr-side${showWalk ? " wide" : ""}`}>
        {/* Hidden rather than removed when folded, so you come back to the same question. */}
        <div className="tr-sheet" id="tr-sheet" hidden={!sheetName || !sheetOpen}>
          {hintShown && <p className="tr-hint">{hintText}</p>}
          {showWalk && (
            <Walkthrough
              steps={walkSteps}
              onHighlight={setWalkGlow}
              onFinish={nextLevel ? () => setParam("level", nextLevel) : undefined}
            />
          )}
          {showTable && <PatternTable rows={patterns} current={frameKey} />}
          {showProblems && (
            <p className="tr-problems">
              {problems.length === 1 ? "One of your examples was skipped:" : "Some of your examples were skipped:"}
              {problems.map((pr, i) => (
                <span key={i}>
                  <b>{pr.src}</b>: {pr.error}.
                </span>
              ))}
            </p>
          )}
        </div>
        <div className="tr-actions">
          {showHints && (
            <>
              <button
                disabled={hintStep >= 3}
                onClick={() => {
                  setHintStep((s) => s + 1);
                  setSheet(true);
                }}
              >
                {hintStep === 0 ? "Hint" : hintStep < 3 ? "Another hint" : "No more hints"}
              </button>
              <button onClick={() => setVerdict(solutions.length === 0 ? "right" : "wrong")}>
                I think it's impossible
              </button>
            </>
          )}
          {finished && nextLevel && !showWalk && (
            <button className="primary" onClick={() => setParam("level", nextLevel)}>
              Next level →
            </button>
          )}
          {tall && sheetName && (
            <button
              className="tr-fold"
              aria-expanded={sheetOpen}
              aria-controls="tr-sheet"
              onClick={() => setSheet(!sheetOpen)}
            >
              {sheetOpen ? "Hide" : "Show"} {sheetName} <span aria-hidden="true">{sheetOpen ? "▾" : "▴"}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Each frame the student has filled, so they can spot the pattern: for (x+p)(x+q), x-tiles = p + q and 1-tiles = pq. */
function PatternTable({ rows, current }: { rows: PatternRow[]; current: string }) {
  return (
    <table className="tr-table" aria-label="Frames you've filled">
      <thead>
        <tr>
          <th>frame</th>
          <th>
            <Tex>{"x^2"}</Tex>
          </th>
          <th>
            <Tex>x</Tex>
          </th>
          <th>
            <Tex>1</Tex>
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key} className={r.key === current ? "current" : undefined}>
            <td>
              <Tex>{L.productTex(r.w, r.h, B)}</Tex>
            </td>
            <td>{r.counts.x2 ?? 0}</td>
            <td>{r.counts.x ?? 0}</td>
            <td>{r.counts["1"] ?? 0}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default defineVisualization({ meta, params, Component: TileRectangles });
