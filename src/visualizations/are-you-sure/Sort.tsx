import { useState } from "react";
import { show, VERDICTS, verdictFrom, type Verdict } from "./claims";
import { S, SORTS } from "./strings";

const W = S.sort;

/** Three claims to test with numbers: one always true, one sometimes, one never. */
export function SortPart({ onDone }: { onDone: () => void }) {
  const [at, setAt] = useState(0);
  const [tried, setTried] = useState<readonly (readonly number[])[]>(SORTS.map(() => []));
  const [chosen, setChosen] = useState<readonly (Verdict | null)[]>(SORTS.map(() => null));
  const claim = SORTS[at];
  const mine = tried[at];
  const now = mine.at(-1);
  const verdict = chosen[at];
  const truth = verdictFrom(claim, claim.pool);
  const works = mine.filter((n) => claim.holds(n));
  const fails = mine.filter((n) => !claim.holds(n));
  /** "Sometimes" is only settled once they have a number of each kind. */
  const settled = (i: number, v: Verdict | null, seen: readonly number[]) =>
    v === verdictFrom(SORTS[i], SORTS[i].pool) &&
    (v !== "sometimes" || (seen.some(SORTS[i].holds) && !seen.every(SORTS[i].holds)));
  const done = settled(at, verdict, mine);
  const update = (seen: readonly number[], v: Verdict | null) => {
    const [t, c] = [tried.with(at, seen), chosen.with(at, v)];
    setTried(t);
    setChosen(c);
    if (SORTS.every((_, i) => settled(i, c[i], t[i]))) onDone();
  };

  return (
    <>
      <div className="ays-board">
        <p className="ays-claim ays-center">{claim.says}</p>
        <div className="ays-numbers" role="group" aria-label={W.numbers}>
          {claim.pool.map((n) => {
            const seen = mine.includes(n);
            const ok = claim.holds(n);
            return (
              <button
                key={n}
                type="button"
                className={seen ? (ok ? "prime" : "broken") : ""}
                aria-pressed={n === now}
                aria-label={`${show(n)}${seen ? `, ${ok ? W.works : W.fails}` : ""}`}
                onClick={() => update([...mine.filter((m) => m !== n), n], verdict)}
              >
                {show(n)}
                {seen && <i aria-hidden="true" />}
              </button>
            );
          })}
        </div>
        <p className="ays-tells" role="status">
          {now === undefined ? W.start : claim.tells(now, claim.holds(now))}
        </p>
      </div>
      <div className="ays-side">
        <p className="ays-question">{W.ask}</p>
        <p>{W.how}</p>
        <div className="ays-row" role="group" aria-label={W.ask}>
          {VERDICTS.map((v) => (
            <button key={v} type="button" aria-pressed={v === verdict} onClick={() => update(mine, v)}>
              {S.judge.verdicts[v]}
            </button>
          ))}
        </div>
        <div role="status" className="ays-said">
          {verdict && done && (
            <>
              <p className="pz-said right-tone">
                {truth === "sometimes" ? W.both(show(works.at(-1)!), show(fails.at(-1)!)) : W.settled[truth]}
              </p>
              <p>{claim.because}</p>
            </>
          )}
          {verdict && !done && (
            <p className="pz-said hint-tone">
              {verdict === truth
                ? W.showBoth
                : (fails.length && verdict === "always") || (works.length && verdict === "never")
                  ? W.look
                  : claim.nudge}
            </p>
          )}
        </div>
        <div className="ays-row" role="group" aria-label={W.claims}>
          {SORTS.map((s, i) => (
            <button key={s.id} type="button" aria-pressed={i === at} onClick={() => setAt(i)}>
              {W.claim(i + 1)}
              {settled(i, chosen[i], tried[i]) && " ✓"}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
