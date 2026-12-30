import { useRef, useState } from "react";
import { toPixels, type Lens } from "../../components/constructions";
import { Walkthrough } from "../../components/puzzles";
import type { XY } from "../../core/constructions";
import { Layout, useBoardSize } from "./Layout";
import { S, WIDTH_WALK } from "./strings";
import { meeting, REACH } from "./tasks";

/** Widths are counted in whole steps, so exactly half of AB can be reached. AB is 80 steps, or 3 on the board. */
const AB = 80;
const UNIT = AB / 3;
const [LEAST, MOST] = [8, 92];
const ENDS: [XY, XY] = [
  [-1.5, 0],
  [1.5, 0],
];

/** Two circles whose widths can be changed, to find when they stop crossing. */
export function WidthPart({ onDone }: { onDone: () => void }) {
  const W = S.width;
  const [width, height] = useBoardSize(0);
  const [a, setA] = useState(AB);
  const [b, setB] = useState(AB);
  /** Each circle has its own width. */
  const [two, setTwo] = useState(false);
  const [finished, setFinished] = useState(false);
  const answered = useRef<number | null>(null);
  const how = meeting(AB, a, b);
  const lens: Lens = { width, height, unit: Math.min(width, height) / (2 * REACH), middle: [0, 0] };
  const [p, q] = ENDS.map((end) => toPixels(lens, end));
  // Where they cross, from the widths and the distance between the centers.
  const along = (a * a - b * b + AB * AB) / (2 * AB);
  const up = how === "twice" ? Math.sqrt(a * a - along * along) : 0;
  const meets: XY[] =
    how === "twice" || how === "touch"
      ? (up > 0 ? [up, -up] : [0]).map((y) => toPixels(lens, [ENDS[0][0] + along / UNIT, y / UNIT]))
      : [];
  return (
    <Layout
      ask={W.ask}
      about={two ? W.aboutTwo : W.about}
      picture={
        <div className="ruler-board" style={{ width, height }}>
          <svg width={width} height={height} role="img" aria-label={`${W.picture}. ${W[how]}`}>
            {how === "twice" && <polygon className="ruler-outline" points={[p, q, meets[0]].join(" ")} />}
            <circle className="ruler-circle" cx={p[0]} cy={p[1]} r={(a / UNIT) * lens.unit} />
            <circle className="ruler-circle" cx={q[0]} cy={q[1]} r={(b / UNIT) * lens.unit} />
            <g className="ruler-given">
              <line x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} />
            </g>
            {meets.map(([x, y]) => (
              <circle key={y} className="ruler-crossing" cx={x} cy={y} r={6} />
            ))}
            {[p, q].map(([x, y], i) => (
              <g key={i} className="ruler-point given">
                <circle className="dot" cx={x} cy={y} r={5} />
                <text x={x + (i ? 16 : -16)} y={y + 24}>
                  {"AB"[i]}
                </text>
              </g>
            ))}
          </svg>
        </div>
      }
    >
      {two ? (
        <>
          <Slider name={W.a} value={a} onChange={setA} says={W[how]} />
          <Slider name={W.b} value={b} onChange={setB} says={W[how]} />
        </>
      ) : (
        <Slider
          name={W.both}
          value={a}
          onChange={(n) => {
            setA(n);
            setB(n);
          }}
          says={W[how]}
        />
      )}
      <figure className="nna-ends" aria-label={W.bars}>
        <span>{W.ab}</span>
        <div>
          <i className="whole" style={{ width: `${(AB / (2 * MOST)) * 100}%` }} />
        </div>
        <span>{W.widths}</span>
        <div>
          <i style={{ width: `${(a / (2 * MOST)) * 100}%` }} />
          <i style={{ width: `${(b / (2 * MOST)) * 100}%` }} />
        </div>
      </figure>
      <p role="status" className="nna-how">
        {W[how]}
      </p>
      <Walkthrough
        steps={WIDTH_WALK}
        onSolved={(step) => {
          // Each circle gets its own width for the last question, or once the questions are skipped.
          if (step === null && answered.current !== 0) setTwo(true);
          answered.current = step;
          if (step !== WIDTH_WALK.length - 1) return;
          setFinished(true);
          onDone();
        }}
      />
      {finished && <p className="nna-lesson">{W.lesson}</p>}
    </Layout>
  );
}

interface SliderProps {
  name: string;
  value: number;
  onChange: (n: number) => void;
  says: string;
}
function Slider({ name, value, onChange, says }: SliderProps) {
  const W = S.width;
  const by = (n: number) => onChange(Math.max(LEAST, Math.min(MOST, value + n)));
  return (
    <div className="nna-slider">
      <span>{name}</span>
      <button type="button" aria-label={`${W.narrower}: ${name}`} disabled={value <= LEAST} onClick={() => by(-4)}>
        −
      </button>
      <input
        type="range"
        min={LEAST}
        max={MOST}
        value={value}
        aria-label={name}
        aria-valuetext={says}
        onChange={(e) => {
          const n = Number(e.target.value);
          // Exactly half is one place on the slider, so it holds on a little.
          onChange(Math.abs(n - AB / 2) <= 1 && Math.abs(n - value) > 1 ? AB / 2 : n);
        }}
      />
      <button type="button" aria-label={`${W.wider}: ${name}`} disabled={value >= MOST} onClick={() => by(4)}>
        +
      </button>
    </div>
  );
}
