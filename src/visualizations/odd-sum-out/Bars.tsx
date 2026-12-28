import { motion } from "motion/react";
import { smooth } from "../../core/animation";
import { make, show, type Fact } from "./logic";
import { S } from "./strings";

/** More copies than this are too thin to read. */
const MOST_COPIES = 12;

/** Two numbers end to end, beside the one they should make. A number below zero goes back to the left. */
export function Bars({ numbers, fact, times }: { numbers: readonly number[]; fact: Fact; times: boolean }) {
  const [made, a, b] = fact.map((i) => numbers[i]);
  if (times && Math.min(a, b) > MOST_COPIES) return null;
  const total = make(a, b, times);
  const parts = times
    ? Array.from({ length: Math.min(a, b) }, (_, i) => ({ n: Math.max(a, b), at: i * Math.max(a, b), kind: "one" }))
    : [
        { n: a, at: 0, kind: "one" },
        { n: b, at: a, kind: "two" },
      ];
  const lowest = Math.min(0, made, a, total);
  const span = Math.max(0, made, a, total) - lowest;
  const x = (n: number) => `${((n - lowest) / span) * 100}%`;
  const bar = (n: number, at: number) => ({ left: x(Math.min(at, at + n)), width: `${(Math.abs(n) / span) * 100}%` });
  const arrows = [made, a, b].some((n) => n < 0);
  const label = (n: number) => (!arrows ? show(n) : n < 0 ? `← ${show(n)}` : `${show(n)} →`);
  // Going back over the first bar needs a row of its own.
  const back = !times && a * b < 0;
  return (
    <div className={`os-bars${back ? " back" : ""}`} role="img" aria-label={S.bars(numbers, fact, times)}>
      <div className="os-bar made" style={bar(made, 0)}>
        <span>{label(made)}</span>
      </div>
      {parts.map(({ n, at, kind }, i) => (
        <motion.div
          key={i}
          className={`os-bar ${kind}`}
          style={bar(n, at)}
          initial={{ x: 60, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ duration: 0.45, delay: times ? i * 0.05 : i * 0.3, ease: smooth }}
        >
          <span>{label(n)}</span>
        </motion.div>
      ))}
      {[made, ...(total === made ? [] : [total])].map((n) => (
        <div key={n} className={`os-end ${n === made ? "made" : "off"}`} style={{ left: x(n) }} />
      ))}
      {lowest < 0 && <div className="os-end zero" style={{ left: x(0) }} />}
    </div>
  );
}
