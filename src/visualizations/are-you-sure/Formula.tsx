import { useState } from "react";
import { S } from "./strings";

const W = S.formula;
const MOST = 20;
/** What n² + n + this comes to. */
const KINDS = [11, 17] as const;
export const valueAt = (n: number, k: number) => n * n + n + k;
export function smallestFactor(value: number): number {
  for (let d = 2; d * d <= value; d++) if (value % d === 0) return d;
  return value;
}
export const isPrime = (value: number) => value > 1 && smallestFactor(value) === value;
/** The first n that isn't prime is worked out here, not written down. */
export const firstBreak = (k: number) =>
  Array.from({ length: k }, (_, i) => i + 1).find((n) => !isPrime(valueAt(n, k)))!;

/** n² + n + 11 is prime again and again. Find the n that ruins it. */
export function FormulaPart({ onDone }: { onDone: () => void }) {
  const [k, setK] = useState<(typeof KINDS)[number]>(KINDS[0]);
  const [all, setAll] = useState<Record<number, readonly number[]>>({});
  const tried = all[k] ?? [];
  const now = tried.at(-1) ?? null;
  const first = firstBreak(k);
  const found = tried.includes(first);
  const unlocked = (all[KINDS[0]] ?? []).includes(firstBreak(KINDS[0]));
  const broken = tried.some((n) => !isPrime(valueAt(n, k)));
  const choose = (n: number) => {
    setAll({ ...all, [k]: [...tried.filter((t) => t !== n), n] });
    if (n === first) onDone();
  };
  const value = now === null ? null : valueAt(now, k);
  const factor = value && smallestFactor(value);

  return (
    <>
      <div className="ays-board">
        <div className="ays-sum" role="status">
          {now === null ? (
            <p className="big">{W.other(k)}</p>
          ) : (
            <>
              <p className="big">
                {now}² + {now} + {k}
              </p>
              <p className="dim">
                {now * now} + {now} + {k} =
              </p>
              <p className="huge">{value}</p>
              <p className={`pz-said ${isPrime(value!) ? "right-tone" : "hint-tone"}`}>
                {isPrime(value!) ? W.prime : W.notPrime(factor!, value! / factor!)}
              </p>
            </>
          )}
        </div>
        <div className="ays-numbers" role="group" aria-label={W.numbers}>
          {Array.from({ length: MOST }, (_, i) => i + 1).map((n) => {
            const seen = tried.includes(n);
            const prime = isPrime(valueAt(n, k));
            return (
              <button
                key={n}
                type="button"
                className={seen ? (prime ? "prime" : "broken") : ""}
                aria-pressed={n === now}
                aria-label={`n = ${n}${seen ? `, ${prime ? W.prime : "not prime"}` : ""}`}
                onClick={() => choose(n)}
              >
                {n}
                {seen && <i aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </div>
      <div className="ays-side">
        <p className="ays-question plain">{W.ask(k)}</p>
        <p>{W.how}</p>
        <div role="status" className="ays-said">
          {found ? (
            <>
              <p className="pz-said right-tone">{W.found(first)}</p>
              <p>{W.why(first)}</p>
              <p className="ays-lesson">{W.lesson(first)}</p>
              <p>{k === KINDS[0] ? W.tryOther(KINDS[1]) : W.longer}</p>
            </>
          ) : broken ? (
            <p className="pz-said hint-tone">{W.earlier}</p>
          ) : (
            <p>{tried.length ? W.soFar(tried.length) : W.start}</p>
          )}
        </div>
        {unlocked && (
          <div className="ays-row" role="group" aria-label={W.which}>
            {KINDS.map((x) => (
              <button key={x} type="button" aria-pressed={x === k} onClick={() => setK(x)}>
                {W.other(x)}
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
