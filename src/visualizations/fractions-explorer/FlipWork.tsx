import { motion } from "motion/react";
import { Tex } from "../../components/Tex";
import { smooth } from "../../core/animation";
import { fracTex, pieceName, type Frac } from "./logic";
import "./work.css";

/** Seconds into the flip phase before the second fraction turns over. */
const FLIP_DELAY = 1;
/** Distance between the top and bottom rows, in em (matches .fx-flip-row and .fx-flip-bars). */
const PITCH = 1.41;

/**
 * When each phase of dividing starts, in ms. Phase 0 is the bars being measured. Then:
 * 1 = the second fraction flips and ÷ turns into ×, 2 = written as one fraction,
 * 3 = the shared bottom is crossed out, 4 = it's gone. The last number is when it's finished.
 */
export function flipPhases(a: Frac, b: Frac, skipBars = false): number[] {
  const bars = skipBars ? 0 : 1700 + Math.ceil(a.n / b.n) * 400;
  return [bars, bars + 4600, bars + 7000, bars + 8800, bars + 11000];
}

/** One line of explanation for each phase, as TexText. */
export function flipCaption(a: Frac, b: Frac, phase: number): string {
  const size = pieceName(a.d);
  if (phase === 0) return `Lay $${over(b)}$ along $${over(a)}$ again and again. How many times does it fit?`;
  if (phase === 1)
    return `Now with numbers. There are ${b.d} ${size} in 1, and each group uses ${b.n}, so $${b.d} \\div ${b.n} = ${over(flipped(b))}$ groups fit in 1. Dividing by $${over(b)}$ is multiplying by $${over(flipped(b))}$.`;
  if (phase === 2) return "Multiply the tops, and multiply the bottoms.";
  if (phase === 3)
    return `Both amounts were cut into ${size}, so ${a.d} is on the top and on the bottom. It cancels: only the number of pieces matters.`;
  return `What's left: ${a.n} ${a.n === 1 ? "piece" : "pieces"}, in groups of ${b.n}. The same answer as the bars!`;
}

const flipped = (f: Frac): Frac => ({ n: f.d, d: f.n });
/** Always as a top over a bottom, so there's something to flip (4 is 4/1). */
const over = (f: Frac) => `\\frac{${f.n}}{${f.d}}`;

/** a ÷ b = …, where the second fraction turns over, the two join up, and the shared bottom cancels. */
export function FlipWork({
  a,
  b,
  phase,
  colors,
}: {
  a: Frac;
  b: Frac;
  phase: number;
  colors: { a: string; b: string };
}) {
  const move = { duration: 1.3, ease: smooth, delay: FLIP_DELAY };
  const quick = { duration: 0.55, ease: smooth };
  const joined = phase >= 2;
  const gone = phase >= 4;
  const strike = phase >= 3;

  const cell = (n: number, color: string, cancels: boolean, from?: "above" | "below") => (
    <motion.span
      className="fx-flip-cell"
      style={{ color }}
      initial={false}
      animate={cancels && gone ? { width: "0em", opacity: 0 } : { width: "1.3em", opacity: 1 }}
      transition={quick}
    >
      <motion.span
        className="fx-work-k"
        // The top and bottom of the second fraction swap places, passing on either side of each other.
        initial={from ? { y: `${from === "above" ? -PITCH : PITCH}em`, x: "0em" } : false}
        animate={from ? { y: "0em", x: ["0em", from === "above" ? "-0.75em" : "0.75em", "0em"] } : undefined}
        transition={move}
      >
        {n}
        {cancels && strike && (
          <motion.span
            className="fx-work-strike"
            initial={{ scaleX: 0, rotate: -35 }}
            animate={{ scaleX: 1, rotate: -35 }}
            transition={quick}
          />
        )}
      </motion.span>
    </motion.span>
  );
  const times = (from: number) => (
    <motion.span
      className="fx-flip-op"
      initial={false}
      animate={{ width: gone ? "0em" : "1.1em", opacity: joined && !gone ? 1 : 0, y: joined ? "0em" : `${from}em` }}
      transition={quick}
    >
      ×
    </motion.span>
  );

  return (
    <span className="fx-work">
      <Tex>{`${fracTex(a, colors.a)} \\div ${fracTex(b, colors.b)} =`}</Tex>
      {phase === 0 ? (
        <span>?</span>
      ) : (
        <motion.span
          className="fx-flip"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, ease: smooth }}
        >
          <span className="fx-flip-row">
            {cell(a.n, colors.a, false)}
            {times(PITCH / 2)}
            {cell(b.d, colors.b, true, "below")}
          </span>
          <span className="fx-flip-bars">
            <motion.span
              style={{ background: colors.a }}
              initial={false}
              animate={{ width: gone ? "0em" : "1.3em" }}
              transition={quick}
            />
            <motion.span
              initial={false}
              animate={{ width: gone ? "0em" : "1.1em", scaleX: joined ? 1 : 0 }}
              transition={quick}
            />
            <span style={{ width: "1.3em", background: colors.b }} />
          </span>
          <span className="fx-flip-row">
            {cell(a.d, colors.a, true)}
            {times(-PITCH / 2)}
            {cell(b.n, colors.b, false, "above")}
          </span>
          {/* ÷ becomes × as the fraction turns over. */}
          <motion.span className="fx-flip-middle" animate={{ opacity: joined ? 0 : 1 }} transition={quick}>
            <motion.span
              initial={{ opacity: 1, rotate: 0 }}
              animate={{ opacity: 0, rotate: 90 }}
              transition={{ ...move, duration: 0.7 }}
            >
              ÷
            </motion.span>
            <motion.span
              initial={{ opacity: 0, rotate: -90 }}
              animate={{ opacity: 1, rotate: 0 }}
              transition={{ ...move, duration: 0.7, delay: FLIP_DELAY + 0.5 }}
            >
              ×
            </motion.span>
          </motion.span>
        </motion.span>
      )}
    </span>
  );
}
