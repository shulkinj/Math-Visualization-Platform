import { useState } from "react";
import { ARGUMENTS, S } from "./strings";

const W = S.reasons;

/** Five arguments to judge: does it prove the claim or not? */
export function ReasonsPart({ onDone }: { onDone: () => void }) {
  const [at, setAt] = useState(0);
  const [answers, setAnswers] = useState<readonly (boolean | null)[]>(ARGUMENTS.map(() => null));
  const { claim, says, proves, because, nudge } = ARGUMENTS[at];
  const answer = answers[at];
  const right = answer === proves;
  const choose = (yes: boolean) => {
    const next = answers.with(at, yes);
    setAnswers(next);
    if (next.every((a, i) => a === ARGUMENTS[i].proves)) onDone();
  };
  return (
    <>
      <div className="ays-board ays-argument">
        <p className="dim">{W.claim}</p>
        <p className="ays-claim">{claim}</p>
        <p className="dim">{W.says}</p>
        <blockquote>{says}</blockquote>
      </div>
      <div className="ays-side">
        <p className="ays-question">{W.ask}</p>
        <p>{W.how}</p>
        <div className="ays-row" role="group" aria-label={W.ask}>
          {[true, false].map((yes) => (
            <button key={String(yes)} type="button" aria-pressed={answer === yes} onClick={() => choose(yes)}>
              {yes ? W.yes : W.no}
            </button>
          ))}
        </div>
        <div role="status" className="ays-said">
          {answer !== null && (
            <>
              <p className={`pz-said ${right ? "right-tone" : "hint-tone"}`}>{right ? W.right(proves) : nudge}</p>
              {right && <p>{because}</p>}
            </>
          )}
        </div>
        <div className="ays-row">
          <button type="button" disabled={at === 0} onClick={() => setAt(at - 1)}>
            {W.before}
          </button>
          <span className="dim">{W.count(at + 1, ARGUMENTS.length)}</span>
          {at + 1 < ARGUMENTS.length && (
            <button type="button" className={right ? "primary" : ""} onClick={() => setAt(at + 1)}>
              {W.after}
            </button>
          )}
        </div>
      </div>
    </>
  );
}
