import { motion } from "motion/react";
import { evalSide, rat, ratTex, substitutedTex, type Equation, type Rat, type Status } from "../../core/algebra";
import { smooth } from "../../core/animation";
import { C } from "../../theme/colors";
import { Tex, TexText } from "../Tex";
import "./equation.css";

export interface SolutionSummaryProps {
  /** Final status; renders nothing while still "solving". */
  status: Status;
  /** The original equation, used to check the answer. */
  start: Equation;
  /** For inequalities, which have a graph; see components/solving. */
  showGraph?: boolean;
  /** Shown next to the headline (e.g. a score). */
  aside?: React.ReactNode;
  /** Shown below (e.g. buttons). */
  children?: React.ReactNode;
}

/** The ending: x = value with a check in the original, or why there's no solution / every x works. */
export function SolutionSummary({ status: st, start, aside, children }: SolutionSummaryProps) {
  if (st.kind === "solving") return null;
  const sides = (x: Rat) => `${ratTex(evalSide(start.left, x))} \\text{ and } ${ratTex(evalSide(start.right, x))}`;

  let headline: React.ReactNode;
  let body: React.ReactNode;
  if (st.kind === "solved") {
    const v = st.value;
    headline = <Tex>{`x = \\color{${C.YELLOW}}{${ratTex(v)}}`}</Tex>;
    body = (
      <div className="eqv-check">
        <span className="eqv-why">Check it in the original:</span> <Tex>{substitutedTex(start, v, C.YELLOW)}</Tex>
        <Tex>{`\\quad\\Rightarrow\\quad ${ratTex(evalSide(start.left, v))} = ${ratTex(evalSide(start.right, v))}\\;\\color{${C.GREEN}}{\\checkmark}`}</Tex>
      </div>
    );
  } else if (st.kind === "none") {
    headline = <TexText>{`$${ratTex(st.left)} = ${ratTex(st.right)}$ is never true!`}</TexText>;
    body = (
      <TexText className="eqv-why">
        {`The $x$'s cancelled out completely, which means no value of $x$ can balance the original equation. Try some: with $x = 0$ the sides are $${sides(rat(0))}$; with $x = 10$ they are $${sides(rat(10))}$. They never meet.`}
      </TexText>
    );
  } else {
    headline = <TexText>{`$${ratTex(st.value)} = ${ratTex(st.value)}$ is always true!`}</TexText>;
    body = (
      <TexText className="eqv-why">
        {`The $x$'s cancelled and what's left balances, so every value of $x$ works. With $x = 0$ the sides are $${sides(rat(0))}$; with $x = 10$ they are $${sides(rat(10))}$. The two sides are the same expression in disguise.`}
      </TexText>
    );
  }

  return (
    <motion.div
      className="eqv-result"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: smooth, delay: 0.4 }}
    >
      <div className="eqv-result-head">
        <span className="eqv-headline">{headline}</span>
        {aside}
      </div>
      {body}
      {children}
    </motion.div>
  );
}
