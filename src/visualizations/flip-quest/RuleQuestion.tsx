import { useMemo, useState } from "react";
import { shuffle, streamFor } from "../../core/numberline";
import { S } from "./strings";
import { Status } from "./ui";

/** After level 2: which rule fits everything? No explanation is offered until they choose. */
export function RuleQuestion({ seed, onWin }: { seed: number; onWin: () => void }) {
  const options = useMemo(() => shuffle(streamFor("rule-question", seed), S.rule.options), [seed]);
  const [tried, setTried] = useState<string[]>([]);
  const last = tried[tried.length - 1];
  const solved = last === S.rule.correct;
  return (
    <div className="fq-rule">
      <h2 className="fq-heading">{S.rule.ask}</h2>
      {options.map((o) => (
        <button
          key={o.id}
          className={`fq-option${tried.includes(o.id) ? (o.id === S.rule.correct ? " right" : " wrong") : ""}`}
          disabled={solved || tried.includes(o.id)}
          onClick={() => setTried([...tried, o.id])}
        >
          {o.text}
        </button>
      ))}
      <Status tone={!last ? "plain" : solved ? "good" : "bad"}>
        {solved ? S.rule.right : last ? S.rule.wrong[last] : null}
      </Status>
      <div className="fq-buttons fq-after">
        {solved && (
          <button className="primary" autoFocus onClick={onWin}>
            {S.goOn}
          </button>
        )}
      </div>
    </div>
  );
}
