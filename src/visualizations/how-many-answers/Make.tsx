import { useState } from "react";
import { WhyButton } from "../../components/why";
import { read, type Sign } from "./logic";
import { S } from "./strings";

const SIGNS: readonly Sign[] = ["+", "−", "×", "÷"];
const [LEAST, MOST] = [1, 12];

/** Four numbers and three signs from an expression, if that's all it is. */
function partsOf(text: string): { numbers: number[]; signs: Sign[] } {
  const r = read(text);
  const line = r.ok ? r.line : [];
  const numbers = line.flatMap((x) => (x.kind === "value" ? [x.value.n] : []));
  const signs = line.flatMap((x) => (x.kind === "two" ? [x.sign] : []));
  const plain = numbers.length === 4 && line.length === 7 && numbers.every((n) => n >= LEAST && n <= MOST);
  return plain ? { numbers, signs } : { numbers: [2, 3, 4, 1], signs: ["+", "+", "+"] };
}

/** Choose the numbers and signs by tapping, then play what you made. */
export function Make({ from, onPlay }: { from: string; onPlay: ((text: string) => void) | null }) {
  const [{ numbers, signs }, setParts] = useState(() => partsOf(from));
  const step = (i: number, by: number) =>
    setParts((p) => ({ ...p, numbers: p.numbers.map((n, j) => (j === i ? n + by : n)) }));
  const turn = (i: number) =>
    setParts((p) => ({
      ...p,
      signs: p.signs.map((s, j) => (j === i ? SIGNS[(SIGNS.indexOf(s) + 1) % SIGNS.length] : s)),
    }));
  const text = numbers.map((n, i) => (i === 0 ? String(n) : `${signs[i - 1]} ${n}`)).join(" ");

  return (
    <>
      <p className="hma-question">{S.make.title}</p>
      <div className="hma-maker">
        {numbers.map((n, i) => (
          <span key={i} className="hma-maker-part">
            {i > 0 && (
              <button className="hma-sign two" aria-label={S.make.sign(i, signs[i - 1])} onClick={() => turn(i - 1)}>
                {signs[i - 1]}
              </button>
            )}
            <span className="hma-dial" role="group" aria-label={S.make.number(i + 1)}>
              <WhyButton
                aria-label={`${S.make.number(i + 1)}: ${S.make.more}`}
                why={n >= MOST && S.make.range(LEAST, MOST)}
                onClick={() => step(i, 1)}
              >
                +
              </WhyButton>
              <output>{n}</output>
              <WhyButton
                aria-label={`${S.make.number(i + 1)}: ${S.make.less}`}
                why={n <= LEAST && S.make.range(LEAST, MOST)}
                onClick={() => step(i, -1)}
              >
                −
              </WhyButton>
            </span>
          </span>
        ))}
      </div>
      <div className="hma-row">
        {onPlay ? (
          <button className="primary" onClick={() => onPlay(text)}>
            {S.make.play}
          </button>
        ) : (
          <p className="hma-dim">{S.make.locked}</p>
        )}
      </div>
      <div className="hma-ideas">
        <p>{S.make.ideas}</p>
        <ul>
          {S.make.challenges.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </div>
    </>
  );
}
