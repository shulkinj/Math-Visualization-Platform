import { memo, useEffect, useMemo, useState, type CSSProperties } from "react";
import { play, useFx } from "../../components/fx";
import { eqQ, evalP, mustParse, q, qText, toNumber, toPoly, type QPoly } from "../../core/math/expr";
import { C, MANIM } from "../../theme/colors";
import { CardFace, Expression, letterOf } from "./ui";
import type { ProofCard } from "./views";

const XS = [-3, -2, -1, 0, 1, 2, 3];
const COLORS = [C.BLUE, C.RED, MANIM.PURPLE_A, C.ORANGE, MANIM.TEAL_B, MANIM.PINK, MANIM.MAROON_B, MANIM.GREEN_B];
/** The slider runs across by itself once, until someone takes it. */
const SCRUB_MS = 7000;
const PEEL_MS = 1400;

const valueAt = (p: QPoly, x: number) => p.reduceRight((sum, c) => sum * x + toNumber(c), 0);
const signed = (n: number) => `${n < 0 ? "−" : ""}${Math.abs(n)}`;

/** Try every card at −3 to 3. The true one matches every time, because it's the same graph. */
export function Proof({ prompt, variable, cards }: { prompt: string; variable: string; cards: ProofCard[] }) {
  const { calm } = useFx();
  const [x, setX] = useState(-3);
  const [held, setHeld] = useState(calm);
  const truth = useMemo(() => toPoly(mustParse(prompt, variable)), [prompt, variable]);
  const polys = useMemo(() => cards.map((c) => toPoly(mustParse(c.text, variable))), [cards, variable]);

  useEffect(() => {
    if (held) return;
    const start = performance.now() + 1200;
    // Ten times a second is smooth enough for a slider, and leaves the frames free.
    const t = setInterval(() => {
      const part = Math.max(0, (performance.now() - start) / SCRUB_MS);
      setX(Math.min(3, Math.round((-3 + 6 * part) * 10) / 10));
      if (part >= 1) clearInterval(t);
    }, 100);
    return () => clearInterval(t);
  }, [held]);

  const near = Math.round(x);
  useEffect(() => play("tick"), [near]);

  return (
    <div className="fe-proof">
      <div className="fe-table-wrap">
        <Table
          prompt={prompt}
          variable={variable}
          cards={cards}
          truth={truth}
          polys={polys}
          near={near}
          reached={Math.floor(x)}
        />
      </div>
      <div className="fe-graph">
        <Graph truth={truth} polys={polys} cards={cards} x={x} />
        <label className="fe-slider">
          <span>
            {variable} = {signed(x)}
          </span>
          <input
            type="range"
            min={-3}
            max={3}
            step={0.1}
            value={x}
            aria-label={`Value of ${variable}`}
            onChange={(e) => {
              setHeld(true);
              setX(Number(e.target.value));
            }}
          />
        </label>
      </div>
      <p className="fe-moral">
        {cards.filter((c) => c.real).length > 1
          ? "Every true card is the same graph, however it's written. Only the imposter leaves it."
          : "Matching at a few numbers proves nothing. Equal expressions match everywhere: they are the same graph."}
      </p>
    </div>
  );
}

/**
 * The slider moves ten times a second, but the table only changes when it passes a whole number. Exact arithmetic is
 * too slow to do on every step on a Chromebook.
 */
const Table = memo(function Table({
  prompt,
  variable,
  cards,
  truth,
  polys,
  near,
  reached,
}: {
  prompt: string;
  variable: string;
  cards: ProofCard[];
  truth: QPoly;
  polys: QPoly[];
  near: number;
  /** Columns up to here have been checked. */
  reached: number;
}) {
  const values = useMemo(
    () =>
      polys.map((p) =>
        XS.map((n) => {
          const value = evalP(p, q(n));
          return { text: qText(value), same: eqQ(value, evalP(truth, q(n))) };
        }),
      ),
    [polys, truth],
  );
  return (
    <table className="fe-table">
      <thead>
        <tr>
          <th scope="col">{variable} =</th>
          {XS.map((n) => (
            <th key={n} scope="col" className={n === near ? "fe-col" : ""}>
              {signed(n)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        <tr className="fe-row-prompt">
          <th scope="row">
            <Expression text={prompt} />
          </th>
          {XS.map((n) => (
            <td key={n} className={n === near ? "fe-col" : ""}>
              {qText(evalP(truth, q(n)))}
            </td>
          ))}
        </tr>
        {cards.map((c, i) => (
          <tr key={i} className={c.real ? "fe-row-real" : ""}>
            <th scope="row" style={{ "--line": c.real ? C.YELLOW : COLORS[i % COLORS.length] } as CSSProperties}>
              <CardFace text={c.text} index={i} />
            </th>
            {XS.map((n) => {
              const { same, text } = values[i][n + 3];
              return (
                <td
                  key={n}
                  className={`${n === near ? "fe-col" : ""} ${n <= reached ? (same ? "fe-match" : "fe-miss") : ""}`}
                >
                  {text}
                  <span className="fe-mark">{n <= reached ? (same ? "✓" : "✗") : ""}</span>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
});

const W = 400;
const H = 300;

/** Fakes start on the truth and peel away to where they belong. */
function Graph({ truth, polys, cards, x }: { truth: QPoly; polys: QPoly[]; cards: ProofCard[]; x: number }) {
  const { calm } = useFx();
  const [peel, setPeel] = useState(calm ? 1 : 0);
  useEffect(() => {
    if (calm) return;
    let frame = 0;
    const start = performance.now() + 500;
    const step = (now: number) => {
      setPeel(Math.min(1, Math.max(0, (now - start) / PEEL_MS)));
      if (now < start + PEEL_MS) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [calm]);
  const ease = 1 - (1 - peel) ** 3;
  // Tall enough for the truth, with room around it. Fakes may run off the edge.
  const [low, high] = useMemo(() => {
    const ys = Array.from({ length: 31 }, (_, i) => valueAt(truth, -3 + i / 5));
    const [a, b] = [Math.min(0, ...ys), Math.max(0, ...ys)];
    const pad = Math.max(2, (b - a) * 0.25);
    return [a - pad, b + pad];
  }, [truth]);
  const px = (v: number) => ((v + 3.3) / 6.6) * W;
  const py = (v: number) => H - ((v - low) / (high - low)) * H;
  const clampY = (v: number) => Math.max(-H, Math.min(2 * H, py(v)));
  const y = (p: QPoly, at: number) => {
    const t = valueAt(truth, at);
    return t + (valueAt(p, at) - t) * ease;
  };
  const draw = (p: QPoly) =>
    Array.from({ length: 67 }, (_, i) => -3.3 + i / 10)
      .map((v, i) => `${i ? "L" : "M"}${px(v).toFixed(1)} ${clampY(y(p, v)).toFixed(1)}`)
      .join("");
  const line = draw(truth);
  const lines = polys.map(draw);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label="The graphs of every card. A true one lies on the prompt's graph."
    >
      <g stroke={MANIM.BLUE_E} strokeWidth={1} opacity={0.6}>
        {XS.map((n) => (
          <path key={n} d={`M${px(n)} 0V${H}`} />
        ))}
      </g>
      <path d={`M0 ${py(0)}H${W}M${px(0)} 0V${H}`} stroke="var(--fg)" strokeWidth={1.5} />
      <path d={line} fill="none" stroke={C.YELLOW} strokeWidth={9} opacity={0.35} />
      {polys.map((p, i) =>
        cards[i].real ? null : (
          <g key={i}>
            <path
              d={lines[i]}
              fill="none"
              stroke={COLORS[i % COLORS.length]}
              strokeWidth={2.5}
              strokeDasharray={i % 2 ? "9 5" : undefined}
            />
            {tag(p, i)}
          </g>
        ),
      )}
      {lines.map((d, i) => cards[i].real && <path key={i} d={d} fill="none" stroke={C.YELLOW} strokeWidth={3} />)}
      <path d={`M${px(x)} 0V${H}`} stroke={C.WHITE} strokeDasharray="3 5" />
      {polys.map((p, i) => (
        <circle
          key={i}
          cx={px(x)}
          cy={clampY(y(p, x))}
          r={cards[i].real ? 6 : 4.5}
          fill={cards[i].real ? C.YELLOW : COLORS[i % COLORS.length]}
          stroke="var(--bg)"
        />
      ))}
    </svg>
  );

  /** The card's letter, where its graph is inside the picture. */
  function tag(p: QPoly, i: number) {
    const inside = [3, 2.5, 2, -3, -2.5, -2, 1, -1, 0].map((v) => v - (i % 3) * 0.12);
    const v = inside.find((c) => py(y(p, c)) > 14 && py(y(p, c)) < H - 8) ?? 0;
    return (
      <text x={px(v)} y={clampY(y(p, v)) - 7} fill={COLORS[i % COLORS.length]} fontSize={15} textAnchor="middle">
        {letterOf(i)}
      </text>
    );
  }
}
