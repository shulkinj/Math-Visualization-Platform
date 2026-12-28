import { motion } from "motion/react";
import { S } from "./strings";

/** The three lengths. Each keeps its color: two parts, and the total. */
export type Kind = "one" | "two" | "total";
export interface Lengths {
  parts: readonly [number, number];
  total: number;
}
export const kindOf = ({ parts }: Lengths, n: number): Kind =>
  n === parts[0] ? "one" : n === parts[1] ? "two" : "total";

/** The total above its two parts, end to end. One of them can be covered. */
export function Split({ lengths, cover }: { lengths: Lengths; cover?: "part" | "total" }) {
  const { parts, total } = lengths;
  const [a, b] = parts;
  const width = (n: number) => `${(100 * n) / total}%`;
  const piece = (kind: Kind, n: number, hidden: boolean) => (
    <motion.div
      key={kind}
      className={`cf-bar ${kind}${hidden ? " covered" : ""}`}
      style={{ width: width(n) }}
      initial={false}
      animate={{ scale: hidden ? 0.97 : 1 }}
    >
      {hidden ? "?" : n}
    </motion.div>
  );
  return (
    <div
      className="cf-split"
      role="img"
      aria-label={S.split(cover === "part" ? "?" : a, b, cover === "total" ? "?" : total)}
    >
      <div className="cf-bars">{piece("total", total, cover === "total")}</div>
      <div className="cf-bars">
        {piece("one", a, cover === "part")}
        {piece("two", b, false)}
      </div>
    </div>
  );
}

/** What one side of a statement comes to, above the other side. They end together only when it's true. */
export function Test({
  lengths,
  left,
  sign,
  right,
  answer,
}: {
  lengths: Lengths;
  left: number;
  sign: "+" | "-";
  right: number;
  answer: number;
}) {
  const made = sign === "+" ? left + right : left - right;
  const low = Math.min(0, made);
  const span = Math.max(left, made, answer) - low;
  const at = (from: number, n: number) => ({ left: `${(100 * (from - low)) / span}%`, width: `${(100 * n) / span}%` });
  const ok = made === answer;
  return (
    <div className="cf-test" aria-hidden="true">
      <div className={`cf-bar ${kindOf(lengths, left)}`} style={at(0, left)}>
        {left}
      </div>
      <div
        className={`cf-bar ${kindOf(lengths, right)}${sign === "-" ? " away" : ""}`}
        style={sign === "+" ? at(left, right) : at(left - right, right)}
      >
        {sign === "-" ? `−${right}` : right}
      </div>
      <div className={`cf-bar low ${kindOf(lengths, answer)}`} style={at(0, answer)}>
        {answer}
      </div>
      <div className={`cf-end${ok ? "" : " off"}`} style={{ left: at(made, 0).left }} />
    </div>
  );
}
