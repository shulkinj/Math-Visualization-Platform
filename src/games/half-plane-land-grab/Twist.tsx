import { useEffect, useMemo, useRef, useState } from "react";
import { Board, HalfPlaneLayer, useBoardPixels } from "../../components/board";
import { play, useFx } from "../../components/fx";
import { Tex } from "../../components/Tex";
import { C } from "../../theme/colors";
import { introFor, type Beat, type Intro } from "./intros";
import { BOOM_COLOR, FLOOD } from "./look";
import { discOf } from "./map";
import type { Common } from "./views";

/** Seconds before the first step, and for each one. */
const LEAD = 1.4;
const EACH = 5;
const MINE = C.GREEN;

/** A small map with one worked example on it. The fence morphs from step to step. */
function Example({ intro, beat }: { intro: Intro; beat: Beat }) {
  const { size, reach } = intro;
  const color = beat.zone === "flood" ? FLOOD : beat.zone === "boom" ? BOOM_COLOR : MINE;
  return (
    <div className="lg-example">
      <Board size={size} labelEvery={size > 5 ? 2 : 1} label={beat.say}>
        <Plot reach={beat.zone ? 0 : reach} gem={intro.id === "dashed" ? [1, 2] : undefined} />
        {beat.planes && (
          <HalfPlaneLayer
            planes={beat.planes}
            color={color}
            half={size}
            shade={0.3}
            circle={beat.zone ? undefined : { center: [0, 0], radius: reach }}
          />
        )}
        {beat.points?.map((p) => (
          <Verdict key={p.at.join()} at={p.at} inside={p.inside} />
        ))}
      </Board>
      <p className="lg-example-tex" aria-live="polite">
        {beat.tex ? <Tex>{beat.tex}</Tex> : " "}
      </p>
    </div>
  );
}

function Plot({ reach, gem }: { reach: number; gem?: readonly [number, number] }) {
  const { at, unit } = useBoardPixels();
  const [x, y] = at(0, 0);
  const [gx, gy] = gem ? at(gem[0], gem[1]) : [0, 0];
  return (
    <g>
      {discOf(5).map(([px, py]) => {
        const [cx, cy] = at(px, py);
        return <circle key={`${px},${py}`} cx={cx} cy={cy} r={2} fill="var(--fg)" opacity={0.4} />;
      })}
      {reach > 0 && (
        <>
          <rect x={x - 1.5 * unit} y={y - 1.5 * unit} width={3 * unit} height={3 * unit} fill={MINE} fillOpacity={0.3} stroke={MINE} strokeWidth={1.5} />
          <circle className="lg-reach" cx={x} cy={y} r={reach * unit} fill="none" stroke={MINE} strokeDasharray="2 7" strokeWidth={2} />
          <circle cx={x} cy={y} r={5} fill="var(--fg)" />
        </>
      )}
      {gem && <path d={`M${gx} ${gy - unit * 0.42}l${unit * 0.36} ${unit * 0.34}l${-unit * 0.36} ${unit * 0.5}l${-unit * 0.36} ${-unit * 0.5}z`} style={{ fill: C.GOLD, stroke: "var(--bg)" }} />}
    </g>
  );
} // prettier-ignore

function Verdict({ at: p, inside }: { at: readonly [number, number]; inside: boolean }) {
  const { at, unit } = useBoardPixels();
  const [x, y] = at(p[0], p[1]);
  const color = inside ? C.GREEN : C.RED;
  return (
    <g className="lg-verdict" style={{ transformOrigin: `${x}px ${y}px` }}>
      <circle cx={x} cy={y} r={unit * 0.34} fill="none" stroke={color} strokeWidth={3} />
      <text x={x + unit * 0.42} y={y - unit * 0.3} fill={color} fontSize={Math.max(14, unit * 0.42)} stroke="var(--bg)" strokeWidth={4} paintOrder="stroke">
        {inside ? "in ✓" : "out ✗"}
      </text>
    </g>
  );
} // prettier-ignore

function Steps({ intro, step, pick }: { intro: Intro; step: number; pick: (i: number) => void }) {
  return (
    <ol className="lg-steps-list">
      {intro.beats.map((b, i) => (
        <li key={i} className={i === step ? "lg-now" : i < step ? "lg-past" : ""}>
          <button onClick={() => pick(i)} aria-current={i === step ? "step" : undefined}>
            {b.say}
          </button>
        </li>
      ))}
    </ol>
  );
}

/** On the projector: a title, then the three steps, one after another. */
export function NewTwist({ intro: { id, n, of } }: { intro: NonNullable<Common["intro"]> }) {
  const intro = useMemo(() => introFor(id), [id]);
  const [step, setStep] = useState(0);
  const title = useRef<HTMLHeadingElement>(null);
  const fx = useFx();
  const start = useRef(fx);
  useEffect(() => {
    play("whoosh");
    const timers = [
      setTimeout(() => {
        play("title");
        start.current.burst(title.current, { count: 30, colors: "party", speed: 420 });
      }, 700),
      ...[1, 2].map((i) =>
        setTimeout(
          () => {
            setStep(i);
            play("pop", i * 2);
          },
          (LEAD + i * EACH) * 1000,
        ),
      ),
    ];
    return () => timers.forEach(clearTimeout);
  }, []);
  return (
    <div className="lg-twist">
      <p className="lg-twist-new">
        {id === "basics" ? "Welcome to the map" : `New twist${of > 1 ? ` ${n} of ${of}` : ""}`}
      </p>
      <h1 ref={title}>{intro.title}</h1>
      <div className="lg-twist-body">
        <Example intro={intro} beat={intro.beats[step]} />
        <Steps intro={intro} step={step} pick={setStep} />
      </div>
    </div>
  );
}

/** On a student's device, at their own pace. */
export function TwistCard({ intro: { id, n, of } }: { intro: NonNullable<Common["intro"]> }) {
  const intro = useMemo(() => introFor(id), [id]);
  const [step, setStep] = useState(0);
  const last = step === intro.beats.length - 1;
  return (
    <div className="lg-twist lg-small">
      <p className="lg-twist-new">{id === "basics" ? "Welcome to the map" : `New twist${of > 1 ? ` ${n} of ${of}` : ""}`}</p>
      <h1>{intro.title}</h1>
      <div className="lg-twist-body">
        <Example intro={intro} beat={intro.beats[step]} />
        <div>
          <Steps intro={intro} step={step} pick={setStep} />
          <div className="row">
            <button disabled={!step} onClick={() => setStep(step - 1)}>Back</button>
            <button className="primary" disabled={last} onClick={() => setStep(step + 1)}>Next</button>
            {last && <span className="hint">The round starts soon.</span>}
          </div>
        </div>
      </div>
    </div>
  );
} // prettier-ignore
