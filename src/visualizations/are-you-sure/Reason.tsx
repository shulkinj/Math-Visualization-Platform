import type { ReactNode } from "react";

interface Props {
  steps: readonly string[];
  /** How many are showing. */
  shown: number;
  onShow: (shown: number) => void;
  words: { why: string; more: string; again: string };
  /** What comes after the last step. */
  children?: ReactNode;
}

/** A reason, one step at a time. The picture beside it shows the latest step. */
export function Reason({ steps, shown, onShow, words, children }: Props) {
  return (
    <>
      <ol className="ays-why" aria-live="polite">
        {steps.slice(0, shown).map((s, i) => (
          <li key={i} className={i === shown - 1 ? "now" : ""}>
            {s}
          </li>
        ))}
      </ol>
      <div className="ays-row">
        <button
          type="button"
          className={shown < steps.length ? "primary" : ""}
          onClick={() => onShow(shown === steps.length ? 1 : shown + 1)}
        >
          {shown === 0 ? words.why : shown < steps.length ? words.more : words.again}
        </button>
      </div>
      {shown === steps.length && children}
    </>
  );
}
