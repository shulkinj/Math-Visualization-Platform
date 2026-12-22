import { motion } from "motion/react";
import { useState } from "react";
import { Tex, TexText } from "../../components/Tex";
import { smooth } from "../../core/animation";
import { explainEquivalence, hasProductWithSum } from "../../core/patterns";
import type { Way } from "./Solve";
import { strings as S } from "./strings";
import { num, Panel, parseWhole, RuleTex, valueText } from "./ui";

const MAX_FIGURE = 1_000_000_000;
/** Seconds between lines of the explanation. */
const LINE_DELAY = 1.1;

interface CompareProps {
  /** Two or more ways that look different but always agree. */
  ways: readonly Way[];
  ask: number;
  showWords: boolean;
  /** Whether rules may be written with n. Without that there are no steps to show. */
  symbols: boolean;
  revealWhy: boolean;
}

/** The rules side by side for any figure, and then, one click at a time, why they agree. */
export function Compare({ ways, ask, showWords, symbols, revealWhy }: CompareProps) {
  const [picked, setPicked] = useState<readonly (number | null)[]>([null, null]);
  const [text, setText] = useState(String(ask));
  const typed = parseWhole(text);
  const n = typed !== null && typed >= 1n && typed <= BigInt(MAX_FIGURE) ? Number(typed) : null;

  // Fall back to the first ways that are free, for example after a picked one is deleted.
  const a = ways.find((w) => w.id === picked[0]) ?? ways.find((w) => w.id !== picked[1]) ?? ways[0];
  const b = ways.find((w) => w.id === picked[1] && w !== a) ?? ways.find((w) => w !== a) ?? ways[1];
  const pair = [a, b];

  return (
    <Panel label={S.compare.title(num(ask))} className="vp-compare">
      <p className="vp-prompt">{S.compare.title(num(ask))}</p>
      <label className="vp-row">
        {S.compare.figureInput}
        <input
          className="vp-number"
          type="text"
          inputMode="numeric"
          value={text}
          maxLength={13}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <div className="vp-sides">
        {pair.map((w, side) => (
          <div key={side} className="vp-side">
            {ways.length > 2 ? (
              <select
                value={w.id}
                aria-label={S.compare.pick(side + 1)}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  // Picking the way that's on the other side swaps them.
                  const other = pair[1 - side].id === id ? w.id : pair[1 - side].id;
                  setPicked(side === 0 ? [id, other] : [other, id]);
                }}
              >
                {ways.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="vp-dim">{w.name}</span>
            )}
            {symbols ? <RuleTex kinds={w.kinds} /> : showWords && <span>{S.result.words(w.kinds)}</span>}
            <output className="vp-value">{n === null ? "…" : valueText(w.total, n)}</output>
          </div>
        ))}
      </div>
      {revealWhy && <Why key={`${a.id}:${b.id}`} a={a} b={b} symbols={symbols} />}
    </Panel>
  );
}

/** Think first, then the steps, then the names. */
function Why({ a, b, symbols }: { a: Way; b: Way; symbols: boolean }) {
  const [stage, setStage] = useState<"ask" | "think" | "steps" | "names">("ask");
  if (stage === "ask")
    return (
      <button className="primary" onClick={() => setStage("think")}>
        {S.compare.why}
      </button>
    );
  if (stage === "think" || !symbols)
    return (
      <>
        <p className="vp-prompt">{S.compare.think}</p>
        {symbols && <button onClick={() => setStage("steps")}>{S.compare.steps}</button>}
      </>
    );
  const steps = explainEquivalence(a.kinds, b.kinds);
  return (
    <>
      <p className="vp-prompt">{S.compare.think}</p>
      <div className="vp-sides vp-steps" aria-live="polite">
        <Steps lines={steps.a} />
        <Steps lines={steps.b} />
      </div>
      {stage === "steps" ? (
        <motion.button
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: Math.max(steps.a.length, steps.b.length) * LINE_DELAY, duration: 0.6, ease: smooth }}
          onClick={() => setStage("names")}
        >
          {S.compare.name}
        </motion.button>
      ) : (
        <Names a={a} b={b} />
      )}
    </>
  );
}

function Steps({ lines }: { lines: readonly string[] }) {
  const note = (i: number) => {
    if (i === 0) return S.compare.stepNames.start;
    return i === lines.length - 1 ? S.compare.stepNames.end : S.compare.stepNames.open;
  };
  return (
    <ol className="vp-side">
      {lines.map((line, i) => (
        <motion.li
          key={i}
          className={i === lines.length - 1 ? "last" : ""}
          initial={{ opacity: 0, y: -14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * LINE_DELAY, duration: 0.9, ease: smooth }}
        >
          <Tex>{line}</Tex>
          <span className="vp-dim">{note(i)}</span>
        </motion.li>
      ))}
    </ol>
  );
}

/** The only place algebra vocabulary appears. */
function Names({ a, b }: { a: Way; b: Way }) {
  const N = S.naming;
  const lines = [N.variable, N.expression(a.tex, b.tex), N.term, N.equivalent];
  if (hasProductWithSum(a.kinds) || hasProductWithSum(b.kinds)) lines.push(N.distributive);
  return (
    <motion.div
      className="vp-names"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.8, ease: smooth }}
    >
      <h3>{N.title}</h3>
      <ul>
        {lines.map((line) => (
          <li key={line}>
            {line.split("**").map((part, i) => (i % 2 ? <b key={i}>{part}</b> : <TexText key={i}>{part}</TexText>))}
          </li>
        ))}
      </ul>
    </motion.div>
  );
}
