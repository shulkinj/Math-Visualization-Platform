import { motion } from "motion/react";
import { useSquares } from "../../components/puzzles";
import { useStageSize } from "../../components/Stage";
import { smooth } from "../../core/animation";
import { badStep, colOf, colorOf, DARK, linesIn, rowOf, type Errands } from "./logic";
import { S } from "./strings";

const KNIGHT =
  "M11 35 H31 C32 25 32 11 20 7 L18 2.5 L14.5 7.5 C10.5 10 8.5 15.5 5.5 20.5 C4.5 23.5 8 26 11.5 23.5 C13.5 22 16.5 21.5 19 19.5 C18 25.5 11.5 28 11 35 Z";

/** The board: circles to click, the numbers so far, and the knight. The page decides what a click does. */
export function Board({
  puzzle,
  path,
  onClick,
  lines = false,
  lit = [],
  refused,
  marked = null,
  disabled = false,
}: {
  puzzle: Errands;
  path: readonly number[];
  onClick: (square: number) => void;
  /** Draws a line between squares one move apart. */
  lines?: boolean;
  /** Squares to point out. */
  lit?: readonly number[];
  /** Shakes a square that can't be used. Change `n` to shake it again. */
  refused?: { square: number; n: number } | null;
  /** Whether the route has been marked, and how. A step that isn't a knight's move then shows. */
  marked?: "right" | "wrong" | null;
  disabled?: boolean;
}) {
  const { size, knight, circles, last } = puzzle;
  const stage = useStageSize();
  const room = stage.tall
    ? Math.min(stage.width - 24, stage.height * 0.56)
    : Math.min(stage.height - 24, stage.width * 0.52);
  const side = Math.max(size * 46, Math.floor(room));
  const usable = (s: number) => s === knight || circles.includes(s);
  const { squareProps } = useSquares({ cols: size, count: size * size, skip: (s) => !usable(s) });

  const at = path.at(-1) ?? knight;
  const bad = marked === "wrong" ? badStep(puzzle, path) : -1;
  const [x, y] = [(s: number) => colOf(size, s) + 0.5, (s: number) => rowOf(size, s) + 0.5];
  const share = (n: number) => `${(n / size) * 100}%`;

  const step = (i: number) => {
    const from = i === 0 ? knight : path[i - 1];
    return (
      <line
        key={`${from}-${path[i]}`}
        className={`kn-step${i === bad ? " wrong" : ""}`}
        x1={x(from)}
        y1={y(from)}
        x2={x(path[i])}
        y2={y(path[i])}
      />
    );
  };

  return (
    <div
      className={`kn-board${marked === "right" ? " right" : ""}`}
      role="group"
      aria-label={S.board(size)}
      style={{ width: side, height: side, fontSize: side / size, gridTemplateColumns: `repeat(${size}, 1fr)` }}
    >
      {Array.from({ length: size * size }, (_, s) => {
        const color = colorOf(size, s) === DARK ? "dark" : "light";
        if (!usable(s)) return <div key={s} className={`kn-square ${color}`} />;
        const number = path.indexOf(s) + 1;
        const wrong = bad >= 0 && number === bad + 1;
        const shaking = refused?.square === s;
        return (
          <div key={s} className={`kn-square ${color}`}>
            <button
              type="button"
              {...squareProps(s)}
              className={`kn-spot${s === knight ? " start" : ""}${number ? " on" : ""}${wrong ? " wrong" : ""}${lit.includes(s) ? " lit" : ""}${s === last ? " last" : ""}`}
              aria-label={S.square(puzzle, s, number, s === at) + (wrong ? ", not a knight's move" : "")}
              aria-disabled={disabled}
              onClick={() => !disabled && onClick(s)}
            >
              <motion.span
                // A new key replays the shake.
                key={shaking ? refused.n : 0}
                className="kn-ring"
                animate={shaking ? { x: [0, -7, 7, -5, 5, 0] } : undefined}
                transition={{ duration: 0.4 }}
              >
                {number || ""}
              </motion.span>
              {s === last && (
                <svg className="kn-flag" viewBox="0 0 20 20" aria-hidden="true">
                  <path d="M5 19 V2" />
                  <path className="cloth" d="M5 2.5 L17 6.5 L5 11 Z" />
                </svg>
              )}
            </button>
          </div>
        );
      })}

      <svg className="kn-lines" viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        {lines &&
          linesIn(puzzle).map(([a, b]) => (
            <line key={`${a}-${b}`} className="kn-line" x1={x(a)} y1={y(a)} x2={x(b)} y2={y(b)} />
          ))}
        {path.map((_, i) => i !== bad && step(i))}
        {/* On top, in case another step runs along it. */}
        {bad >= 0 && step(bad)}
      </svg>

      {/* On a circle it moves into the corner, so the number shows. */}
      <motion.div
        className="kn-knight"
        initial={false}
        animate={{
          left: share(x(at)),
          top: share(y(at)),
          scale: at === knight ? 1 : 0.62,
          x: at === knight ? "-50%" : "2%",
          y: at === knight ? "-50%" : "-92%",
        }}
        transition={{ duration: 0.35, ease: smooth }}
        aria-hidden="true"
      >
        <svg viewBox="0 0 38 38">
          <path d={KNIGHT} />
          <circle cx={15.5} cy={13} r={1.6} />
        </svg>
      </motion.div>
    </div>
  );
}
