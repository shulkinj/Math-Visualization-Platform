import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { colorOf, shapeOf, useFx } from "../../components/fx";
import { WILD, type Board } from "../../core/life";
import { EXAMPLES, neighbors, yourTurn, type Example } from "./intros";
import { FIRST } from "./layout";
import { WILD_COLOR } from "./look";
import type { Common } from "./views";

/** On the projector, each step shows for this long, until the teacher picks one. */
const STEP_MS = 11_000;

/**
 * How Life works, a step at a time. On the projector (`auto`) it plays by itself. Students go at their own pace, and
 * `children` gets what goes beside the Next button.
 */
export function Intro({ view, auto, children }: { view: Common; auto?: boolean; children?: (last: boolean) => ReactNode }) {
  const { calm } = useFx();
  const { cells, generations, wild } = view;
  const steps = useMemo(() => [...EXAMPLES, yourTurn({ cells, generations, wild })], [cells, generations, wild]);
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState(false);
  const last = at === steps.length - 1;
  const step = steps[at];
  useEffect(() => {
    if (!auto || picked || last || calm) return;
    const t = setTimeout(() => setAt(at + 1), STEP_MS);
    return () => clearTimeout(t);
  }, [auto, picked, last, calm, at]);
  const go = (i: number) => {
    setAt(i);
    setPicked(true);
  };
  return (
    <section className="lw-intro">
      <h1>How Life works</h1>
      <div className="lw-lesson">
        <Demo key={at} example={step} calm={calm} />
        <div className="lw-words" aria-live={auto ? undefined : "polite"}>
          <h2>{step.title}</h2>
          {step.text.map((t) => <p key={t}>{t}</p>)}
        </div>
      </div>
      <nav className="lw-steps" aria-label="Steps">
        {steps.map((s, i) => (
          <button key={s.title} aria-label={`Step ${i + 1}: ${s.title}`} aria-current={i === at ? "step" : undefined} onClick={() => go(i)}>{i + 1}</button>
        ))}
        {!last && <button className={auto ? "" : "primary lw-big"} onClick={() => go(at + 1)}>Next</button>}
        {children?.(last)}
      </nav>
    </section>
  );
} // prettier-ignore

function Demo({ example, calm }: { example: Example; calm: boolean }) {
  const { frames, ms, still } = example;
  const [generation, setGeneration] = useState(0);
  useEffect(() => {
    if (calm || frames.length < 2) return;
    const t = setInterval(() => setGeneration((g) => (g + 1) % frames.length), ms);
    return () => clearInterval(t);
  }, [calm, frames, ms]);
  if (calm && still[0] !== still[1])
    return (
      <div className="lw-demo" data-pair>
        {still.map((g, i) => (
          <figure key={g}>
            <Picture example={example} board={frames[g]} />
            <figcaption>{i === 0 ? "Before" : g === 1 ? "1 generation later" : `${g} generations later`}</figcaption>
          </figure>
        ))}
      </div>
    );
  return (
    <div className="lw-demo">
      <Picture example={example} board={frames[generation]} />
    </div>
  );
} // prettier-ignore

function Picture({ example: { counts, shapes, title }, board }: { example: Example; board: Board }) {
  const { w, h, cells } = board;
  const n = useMemo(() => neighbors(board), [board]);
  return (
    <svg className="lw-picture" viewBox={`-0.05 -0.05 ${w + 0.1} ${h + 0.1}`} style={{ "--wide": w / h } as CSSProperties} role="img" aria-label={`Example: ${title}`}>
      {Array.from(cells, (v, i) => {
        const soon = (counts || shapes) && !v && n[i] === 3;
        return (
          <g key={i} transform={`translate(${(i % w) + 0.5} ${Math.floor(i / w) + 0.5})`}>
            <rect className="lw-square" x={-0.48} y={-0.48} width={0.96} height={0.96} rx={0.12} />
            {v === WILD && <rect className="lw-live" x={-0.32} y={-0.32} width={0.64} height={0.64} rx={0.14} fill="none" stroke={WILD_COLOR} strokeWidth={0.13} />}
            {v >= FIRST && <rect className="lw-live" x={-0.42} y={-0.42} width={0.84} height={0.84} rx={0.18} fill={colorOf(v - FIRST)} />}
            {v >= FIRST && shapes && <path d={shapeOf(v - FIRST).path} transform="scale(0.24)" fill="#1a1636" />}
            {soon && <rect className="lw-soon" x={-0.4} y={-0.4} width={0.8} height={0.8} rx={0.16} />}
            {counts && (v > 0 || soon) && <text className={v ? "" : "lw-three"} y={0.17}>{n[i]}</text>}
          </g>
        );
      })}
    </svg>
  );
} // prettier-ignore
