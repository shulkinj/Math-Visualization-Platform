import { useState } from "react";
import { S } from "./strings";

const W = S.formula;
const MOST = 20;
/** The first n that isn't prime is worked out here, not written down. */
export const valueAt = (n: number) => n * n + n + 11;
export function smallestFactor(value: number): number {
  for (let d = 2; d * d <= value; d++) if (value % d === 0) return d;
  return value;
}
const isPrime = (value: number) => value > 1 && smallestFactor(value) === value;
export const FIRST_BREAK = Array.from({ length: MOST }, (_, i) => i + 1).find((n) => !isPrime(valueAt(n)))!;

/** n² + n + 11 is prime again and again. Find the n that ruins it. */
export function FormulaPart({ onDone }: { onDone: () => void }) {
  const [tried, setTried] = useState<readonly number[]>([]);
  const [now, setNow] = useState<number | null>(null);
  const found = tried.includes(FIRST_BREAK);
  const broken = tried.some((n) => !isPrime(valueAt(n)));
  const choose = (n: number) => {
    setNow(n);
    if (!tried.includes(n)) setTried([...tried, n]);
    if (n === FIRST_BREAK) onDone();
  };
  const value = now === null ? null : valueAt(now);
  const factor = value && smallestFactor(value);

  return (
    <>
      <div className="ays-board">
        <div className="ays-sum" role="status">
          {now === null ? (
            <p className="big">n² + n + 11</p>
          ) : (
            <>
              <p className="big">
                {now}² + {now} + 11
              </p>
              <p className="dim">
                {now * now} + {now} + 11 =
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
            const prime = isPrime(valueAt(n));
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
        <p className="ays-question plain">{W.ask}</p>
        <p>{W.how}</p>
        <div role="status" className="ays-said">
          {found ? (
            <>
              <p className="pz-said right-tone">{W.found}</p>
              <p>{W.why}</p>
              <p className="ays-lesson">{W.lesson}</p>
            </>
          ) : broken ? (
            <p className="pz-said hint-tone">{W.earlier}</p>
          ) : (
            <p>{tried.length ? W.soFar(tried.length) : W.start}</p>
          )}
        </div>
      </div>
    </>
  );
}
