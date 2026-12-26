import { motion } from "motion/react";
import { useState } from "react";
import { smooth } from "../../core/animation";
import { needsWrap, reach, show, writeLine, type Item, type Line } from "./logic";
import { S } from "./strings";

/** Reads out what a sign would work out: "3 × 4". */
const actionText = (line: Line, id: number) => {
  const used = reach(line, id);
  return used ? writeLine(used.map((i) => line[i])).trim() : "";
};

/**
 * The line of numbers and signs. Every sign is a button, and pointing at one shows which numbers it would use.
 * `refused` shakes a sign that can't be used; change its `n` to shake it again.
 */
export function Board({
  line,
  onTap,
  refused,
  disabled = false,
}: {
  line: Line;
  onTap: (id: number) => void;
  refused?: { id: number; n: number } | null;
  disabled?: boolean;
}) {
  const [hot, setHot] = useState<number | null>(null);
  const used = (hot !== null && !disabled && reach(line, hot)) || [];

  const item = (x: Item, i: number) => {
    const lit = used.includes(i) ? " lit" : "";
    if (x.kind === "value") {
      const text = show(x.value);
      const wrap = needsWrap(x.value, i > 0 && line[i - 1].kind !== "open", line[i + 1]?.kind === "pow");
      const made = x.tree.kind !== "num";
      return (
        <motion.span
          className={`hma-value${made ? " made" : ""}${lit}`}
          initial={made ? { scale: 0.4, opacity: 0 } : false}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.4, ease: smooth }}
        >
          {wrap ? `(${text})` : text}
        </motion.span>
      );
    }
    if (x.kind === "open" || x.kind === "close")
      return <span className="hma-paren">{x.kind === "open" ? "(" : ")"}</span>;
    const what = actionText(line, x.id);
    const shaking = refused?.id === x.id;
    return (
      <motion.button
        // A new key replays the shake.
        key={shaking ? refused.n : 0}
        className={`hma-sign ${x.kind}${lit}`}
        aria-label={what ? S.doIt(what) : x.kind === "two" ? x.sign : x.kind === "neg" ? "−" : String(x.n)}
        disabled={disabled}
        animate={shaking ? { x: [0, -7, 7, -5, 5, 0] } : undefined}
        transition={{ duration: 0.4 }}
        onPointerEnter={(e) => e.pointerType === "mouse" && setHot(x.id)}
        onPointerLeave={() => setHot(null)}
        onFocus={(e) => e.currentTarget.matches(":focus-visible") && setHot(x.id)}
        onBlur={() => setHot(null)}
        onClick={() => {
          setHot(null);
          onTap(x.id);
        }}
      >
        {x.kind === "two" ? x.sign : x.kind === "neg" ? "−" : x.n}
      </motion.button>
    );
  };

  return (
    <div className="hma-line" role="group" aria-label={writeLine(line)}>
      {line.map((x, i) => (
        <motion.span
          key={x.id}
          layout="position"
          className={`hma-item ${x.kind}`}
          transition={{ duration: 0.4, ease: smooth }}
        >
          {item(x, i)}
        </motion.span>
      ))}
    </div>
  );
}
