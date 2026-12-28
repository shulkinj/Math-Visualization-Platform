import { motion } from "motion/react";
import { useSquares } from "../../components/puzzles";
import { smooth } from "../../core/animation";
import { show, type Draft } from "./logic";
import { S } from "./strings";

/** One group: its numbers to click, and the boxes they go in. */
export function Group({
  g,
  numbers,
  draft,
  onNumber,
  onSlot,
  times = false,
  mark = null,
  disabled = false,
  from,
  title,
}: {
  g: number;
  /** Null for a number that isn't known yet. */
  numbers: readonly (number | null)[];
  draft: Draft;
  onNumber: (place: number) => void;
  onSlot: (slot: number) => void;
  times?: boolean;
  mark?: "right" | "wrong" | null;
  disabled?: boolean;
  /** Shows each number's distance from this one, in place of the boxes. */
  from?: number;
  /** Leave out when there's only one group. */
  title?: string;
}) {
  const { squareProps } = useSquares({ cols: numbers.length, count: numbers.length });
  const next = draft.indexOf(null);
  return (
    <div className={`os-group${mark ? ` ${mark}` : ""}`} role="group" aria-label={S.group(g)}>
      <div className="os-numbers">
        {numbers.map((n, i) => {
          const role = draft[0] === i ? "made" : draft.includes(i) ? "part" : "";
          const away = from === undefined || n === null || n === from ? null : Math.abs(n - from);
          return (
            <div key={i} className="os-cell">
              <button
                type="button"
                {...squareProps(i)}
                className={`os-number ${role}${n === from && from !== undefined ? " from" : ""}`}
                aria-label={[
                  n === null ? S.waiting : show(n),
                  ...(role ? [S.used[role === "made" ? 0 : 1]] : []),
                  ...(away !== null ? [S.away(away, from!)] : []),
                ].join(", ")}
                aria-disabled={disabled || n === null}
                onClick={() => !disabled && n !== null && onNumber(i)}
              >
                {n === null ? (
                  "?"
                ) : (
                  // In the last group, it arrives from the other four.
                  <motion.span
                    key={n}
                    initial={title === undefined || g < 4 ? false : { y: -46, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ duration: 0.45, ease: smooth }}
                  >
                    {show(n)}
                  </motion.span>
                )}
              </button>
              {from !== undefined && (
                <span className="os-away" aria-hidden="true">
                  {away === null ? "" : S.awayShort(away)}
                </span>
              )}
            </div>
          );
        })}
      </div>
      {from === undefined && (
        <div className="os-fact">
          {title && <span className="os-title">{title}</span>}
          {draft.map((place, slot) => {
            const n = place === null ? null : numbers[place];
            return (
              <span key={slot} className="os-term">
                {slot > 0 && <span aria-hidden="true">{slot === 1 ? "=" : times ? "×" : "+"}</span>}
                <button
                  type="button"
                  className={`os-slot ${slot === 0 ? "made" : "part"}${n === null ? " empty" : ""}${slot === next && !disabled ? " next" : ""}`}
                  aria-label={S.slot(g, slot, n)}
                  aria-disabled={disabled || n === null}
                  tabIndex={n === null ? -1 : 0}
                  onClick={() => !disabled && n !== null && onSlot(slot)}
                >
                  {n === null ? "" : show(n)}
                </button>
              </span>
            );
          })}
          {mark && <span className="os-mark" role="img" aria-label={mark === "right" ? S.right : S.wrong} />}
        </div>
      )}
    </div>
  );
}
