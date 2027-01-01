import { motion } from "motion/react";
import { useEffect, useEffectEvent, useState } from "react";
import { rat, type Status } from "../../core/algebra";
import { hashString } from "../../core/math/random";
import { graphMistake, type Graph } from "../../core/solving";
import { GraphLine } from "./GraphLine";
import { useWhy } from "../why";
import { MarkedButton, RIGHT_MS, WRONG_MS } from "../practice";

/** How many numbers the line shows. Few enough to tap on a phone. */
const NUMBERS = 11;

/** Graph the solutions by clicking: where they end, whether the end counts, and which way to shade. */
export function GraphAnswer({
  answer,
  seed,
  onWrong,
  onRight,
  onCheered,
}: {
  answer: Status;
  /** Decides where the answer falls on the line, so that its place doesn't give it away. */
  seed: string;
  onWrong: (graph: Graph) => void;
  onRight: (graph: Graph) => void;
  /** The right answer has been celebrated. */
  onCheered: (graph: Graph) => void;
}) {
  const [end, setEnd] = useState<number | null>(null);
  const [closed, setClosed] = useState<boolean>();
  const [dir, setDir] = useState<Graph["dir"]>();
  const [marking, setMarking] = useState<{ graph: Graph; right: boolean } | null>(null);
  const { say, note } = useWhy();
  const settle = useEffectEvent(() => {
    if (marking?.right) onCheered(marking.graph);
    setMarking(null);
  });
  useEffect(() => {
    if (!marking) return;
    const t = window.setTimeout(() => settle(), marking.right ? RIGHT_MS : WRONG_MS);
    return () => window.clearTimeout(t);
  }, [marking]);

  if (answer.kind !== "solved" || !answer.rel) return null;
  const { value, rel } = answer;
  const lo = value.n - 2 - (hashString(seed) % (NUMBERS - 4));
  const ready = end !== null && closed !== undefined && dir !== undefined;
  const busy = marking !== null;
  const missing =
    end === null
      ? "First click a number on the line: where do the solutions start or stop?"
      : closed === undefined
        ? "Choose an open or a filled circle first."
        : "Choose which way to shade first.";

  const check = () => {
    if (!ready || busy) return;
    const graph: Graph = { end, closed, dir };
    const right = graphMistake(graph, value, rel) === null;
    setMarking({ graph, right });
    (right ? onRight : onWrong)(graph);
  };
  const choice = (label: string, chosen: boolean, choose: () => void) => (
    <button type="button" className={chosen ? "chosen" : ""} aria-pressed={chosen} disabled={busy} onClick={choose}>
      {label}
    </button>
  );

  return (
    <motion.div className="eqv-ask ineq-graph" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <p className="eqv-ask-text">
        Graph your answer. Click the number where the solutions start or stop, then choose the circle and the shading.
      </p>
      <GraphLine
        lo={lo}
        hi={lo + NUMBERS - 1}
        end={end === null ? null : rat(end)}
        closed={closed}
        dir={end === null ? undefined : dir}
        onPick={setEnd}
        label={(n) => `End at ${n}`}
        disabled={busy}
      />
      <div className="ineq-choices">
        <div role="group" aria-label="Circle">
          {choice("○ Open", closed === false, () => setClosed(false))}
          {choice("● Filled", closed === true, () => setClosed(true))}
        </div>
        <div role="group" aria-label="Shading">
          {choice("← Shade left", dir === "left", () => setDir("left"))}
          {choice("Shade right →", dir === "right", () => setDir("right"))}
        </div>
        <MarkedButton
          className={`primary ineq-check${ready ? "" : " why-off"}`}
          mark={marking && (marking.right ? "right" : "wrong")}
          moving={busy}
          aria-disabled={!ready}
          onClick={(e) => (ready ? check() : say(missing, e.currentTarget))}
        >
          Check my graph
        </MarkedButton>
        {note}
      </div>
    </motion.div>
  );
}
