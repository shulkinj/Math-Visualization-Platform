import { motion } from "motion/react";
import { useState } from "react";
import { DotFigure, FIGURE_PAD, hexOf } from "../../components/dots";
import { Walkthrough } from "../../components/puzzles";
import { useStageSize } from "../../components/Stage";
import { WhyButton } from "../../components/why";
import { dot, line, type Bubble, type Dot } from "../../core/patterns";
import { S, ODDS_WALK } from "./strings";

const W = S.odds;
const [LEAST, MOST] = [1, 11];
/** Room for the largest numbers, the gap between them, and the space around. */
const COLUMNS = MOST + 1 + 1.5 + 4 * FIGURE_PAD;
/** How wide a hidden stack of pairs is, in dots. */
const HIDDEN = 4;
const half = (n: number) => (n - 1) / 2;

/** An odd number of dots in pairs. Its leftover dot is on the side that faces the other number. */
function oddDots(n: number, side: "left" | "right"): { figure: Dot[]; bubbles: Bubble[] } {
  const pairs = Array.from({ length: half(n) }, (_, i) => line(i + (side === "right" ? 1 : 0), 0, 0, 1, 2));
  const over = side === "left" ? dot(half(n), 0) : dot(0, 1);
  return { figure: [...pairs.flat(), over], bubbles: pairs.map((dots, i) => ({ id: `p${i}`, kind: "k1", dots })) };
}

/** Two odd numbers whose leftover dots pair up, whatever the numbers are. */
export function OddsPart({ onDone }: { onDone: () => void }) {
  const { width, tall } = useStageSize();
  const [numbers, setNumbers] = useState<readonly [number, number]>([5, 7]);
  const [together, setTogether] = useState(false);
  const [hidden, setHidden] = useState(false);
  const space = Math.min(44, (tall ? width - 28 : width * 0.52) / COLUMNS);
  const [a, b] = numbers;
  const pad = FIGURE_PAD * space;
  const [wideA, wideB] = hidden ? [HIDDEN, HIDDEN] : [half(a), half(b)];
  /** Where the second number starts, in dots. Together, the leftover dots share a column. */
  const start = wideA + (together ? 0 : 2.5);
  const all = (wideA + wideB + 1) * space;
  const slide = { type: "tween", duration: 0.9, ease: "easeInOut" } as const;
  const set = (i: 0 | 1, by: number) => setNumbers(i ? [a, b + by] : [a + by, b]);

  return (
    <>
      <div className="ays-board">
        <div
          className="ays-odds"
          role="img"
          aria-label={W.picture(hidden ? W.unknown : String(a), hidden ? W.unknown : String(b), together)}
          style={{ width: COLUMNS * space, height: 2 * space + 2 * pad }}
        >
          <motion.div
            className="ays-odds-row"
            initial={false}
            animate={{ x: (COLUMNS * space - all - 2 * pad - (together ? 0 : 2.5 * space)) / 2 }}
            transition={slide}
          >
            {(["left", "right"] as const).map((side) => {
              const n = side === "left" ? a : b;
              const { figure, bubbles } = oddDots(n, side);
              const at = side === "left" ? 0 : start * space;
              return (
                <motion.div key={side} className="ays-odd" initial={false} animate={{ x: at }} transition={slide}>
                  {hidden ? (
                    <div
                      className="ays-hidden"
                      style={{ width: (HIDDEN + 1) * space + 2 * pad, height: 2 * space + 2 * pad }}
                    >
                      <span
                        style={{
                          left: pad + (side === "right" ? space : 0),
                          top: pad,
                          width: HIDDEN * space,
                          height: 2 * space,
                          borderColor: hexOf("k1"),
                        }}
                      >
                        {W.pairs}
                      </span>
                      <i
                        style={{
                          left: pad + (side === "left" ? HIDDEN + 0.32 : 0.32) * space,
                          top: pad + (side === "left" ? 0.32 : 1.32) * space,
                          width: 0.36 * space,
                          height: 0.36 * space,
                        }}
                      />
                    </div>
                  ) : (
                    <DotFigure figure={figure} bubbles={bubbles} spacing={space} label={String(n)} />
                  )}
                </motion.div>
              );
            })}
            <motion.span
              key={`${wideA}`}
              className="ays-new-pair"
              initial={{ opacity: 0 }}
              animate={{ opacity: together ? 1 : 0 }}
              transition={{ duration: 0.3, delay: together ? 0.8 : 0 }}
              style={{ left: pad + wideA * space, top: pad, width: space, height: 2 * space }}
            />
          </motion.div>
        </div>
        <p className="ays-total" aria-hidden="true">
          {hidden ? "odd + odd" : `${a} + ${b}${together ? ` = ${a + b}` : ""}`}
        </p>
        {!hidden && (
          <div className="ays-steppers">
            {([0, 1] as const).map((i) => (
              <div key={i} className="ays-row" role="group" aria-label={i ? W.second : W.first}>
                <WhyButton aria-label={W.smaller} why={numbers[i] <= LEAST && W.least} onClick={() => set(i, -2)}>
                  −
                </WhyButton>
                <output className="ays-number">{numbers[i]}</output>
                <WhyButton aria-label={W.bigger} why={numbers[i] >= MOST && W.most(MOST)} onClick={() => set(i, 2)}>
                  +
                </WhyButton>
              </div>
            ))}
          </div>
        )}
        <div className="ays-row center">
          <button
            type="button"
            className="primary"
            onClick={() => {
              setTogether(!together);
              onDone();
            }}
          >
            {together ? W.apart : W.together}
          </button>
          <button type="button" aria-pressed={hidden} onClick={() => setHidden(!hidden)}>
            {hidden ? W.show : W.hide}
          </button>
        </div>
        <p role="status" className="ays-center">
          {together ? W.joined : W.waiting} {hidden && !together && W.hidden}
        </p>
      </div>
      <div className="ays-side">
        <p className="ays-question">{W.ask}</p>
        <p>{W.how}</p>
        <Walkthrough steps={ODDS_WALK} />
      </div>
    </>
  );
}
