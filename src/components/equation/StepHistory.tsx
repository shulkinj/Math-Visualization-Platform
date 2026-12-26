import { motion } from "motion/react";
import { useEffect, useRef } from "react";
import { equationTex, type Equation } from "../../core/algebra";
import { smooth } from "../../core/animation";
import { Tex } from "../Tex";
import "./equation.css";

export interface StepHistoryProps {
  history: { eq: Equation }[];
  /** Index of the current step; the others can be clicked to branch from. */
  activeIndex: number;
  onPick: (index: number) => void;
  disabled?: boolean;
  title?: string;
  className?: string;
}

/** A column listing every equation reached; click one to go back and try another path. */
export function StepHistory({
  history,
  activeIndex,
  onPick,
  disabled = false,
  title = "Your path",
  className,
}: StepHistoryProps) {
  const list = useRef<HTMLElement>(null);
  useEffect(() => {
    // Only the list: on a phone it's along the bottom of a page that shouldn't move.
    const el = list.current;
    el?.scrollTo({ top: el.scrollHeight, left: el.scrollWidth, behavior: "smooth" });
  }, [history.length]);
  return (
    <aside ref={list} className={`eqv-history${className ? ` ${className}` : ""}`} aria-label="Your steps">
      <div className="eqv-history-title">{title}</div>
      {history.map((s, i) => (
        <motion.button
          key={i}
          className={`eqv-step${i === activeIndex ? " current" : ""}`}
          disabled={disabled || i === activeIndex}
          onClick={() => onPick(i)}
          title={i === activeIndex ? undefined : "Go back to this step and try a different path"}
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.4, ease: smooth }}
        >
          <span className="eqv-step-n">{i}</span>
          <Tex>{equationTex(s.eq)}</Tex>
        </motion.button>
      ))}
      {history.length > 1 && <p className="eqv-why eqv-history-tip">Click an earlier step to branch off from there.</p>}
    </aside>
  );
}
