import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import {
  evalSide,
  holdsAt,
  isStrict,
  rat,
  ratTex,
  relOf,
  relTex,
  substitutedTex,
  type Order,
} from "../../core/algebra";
import { smooth } from "../../core/animation";
import { C } from "../../theme/colors";
import type { SolutionSummaryProps } from "../equation";
import { Tex, TexText } from "../Tex";
import { GraphLine } from "./GraphLine";

const WORDS: Record<Order, string> = { "<": "less than", ">": "greater than", "<=": "less than", ">=": "greater than" };

/** The ending for an inequality: every solution in words and on a number line, and numbers to test in the original. */
export function InequalitySummary({ status: st, start, aside, children, showGraph = true }: SolutionSummaryProps) {
  const [tested, setTested] = useState<number[]>([]);
  // On a phone, the result can be below the fold.
  const said = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (tested.length) said.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [tested]);
  if (st.kind === "solving") return null;
  const last = tested.at(-1);

  let headline: string;
  let words: string;
  if (st.kind === "solved") {
    const v = ratTex(st.value);
    headline = `$x ${relTex(st.rel!)} \\color{${C.YELLOW}}{${v}}$`;
    words = isStrict(st.rel!)
      ? `Every number ${WORDS[st.rel!]} $${v}$ works, but not $${v}$ itself.`
      : `$${v}$ works, and so does every number ${WORDS[st.rel!]} it.`;
  } else if (st.kind === "none") {
    headline = `$${ratTex(st.left)} ${relTex(st.rel!)} ${ratTex(st.right)}$ is never true!`;
    words = "The $x$'s cancelled out and left something false, so no number works.";
  } else {
    headline = `$${ratTex(st.value)} ${relTex(st.rel!)} ${ratTex(st.right!)}$ is always true!`;
    words = "The $x$'s cancelled out and left something true, so every number works.";
  }
  const middle = st.kind === "solved" ? Math.round(st.value.n / st.value.d) : 0;
  const x = last === undefined ? null : rat(last);
  const works = x && holdsAt(start, x);
  return (
    <motion.div
      className="eqv-result"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: smooth, delay: 0.4 }}
    >
      <div className="eqv-result-head">
        <TexText className="eqv-headline">{headline}</TexText>
        <TexText className="eqv-why">{words}</TexText>
        {aside}
      </div>
      {showGraph && (
        <>
          <GraphLine
            lo={middle - 5}
            hi={middle + 5}
            end={st.kind === "solved" ? st.value : null}
            closed={st.kind === "solved" ? !isStrict(st.rel!) : undefined}
            dir={
              st.kind === "none" ? undefined : st.kind === "all" ? "all" : st.rel!.startsWith("<") ? "left" : "right"
            }
            tried={new Map(tested.map((n) => [n, holdsAt(start, rat(n))]))}
            onPick={(n) => setTested((t) => [...t, n])}
            label={(n) => `Test ${n}`}
          />
          <p className={`ineq-test${x ? (works ? " works" : " fails") : ""}`} role="status" ref={said}>
            {x ? (
              <>
                <Tex>{substitutedTex(start, x, C.YELLOW)}</Tex>
                <Tex>{`\\quad\\Rightarrow\\quad ${ratTex(evalSide(start.left, x))} ${relTex(relOf(start))} ${ratTex(evalSide(start.right, x))}`}</Tex>
                <b>{works ? "True, so it's a solution." : "False, so it isn't a solution."}</b>
              </>
            ) : (
              <span className="eqv-why">Click any number to test it in the original.</span>
            )}
          </p>
        </>
      )}
      {children}
    </motion.div>
  );
}
