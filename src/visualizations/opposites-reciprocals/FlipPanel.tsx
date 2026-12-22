import { useState } from "react";
import { Tex } from "../../components/Tex";
import { C } from "../../theme/colors";
import {
  flipDiscoveries,
  isZero,
  nearest,
  numText,
  numTex,
  opposite,
  reciprocal,
  same,
  termTex,
  val,
  ZERO_FOUND,
  type Flip,
  type FlipStep,
  type Num,
} from "./logic";
import { Arc, arcLift, Dot, LINE_Y, NumberLine, Tag } from "./NumberLine";
import { step, usePlayhead } from "./playhead";
import { Page, Starts, type PanelProps } from "./shared";

const RANGE: [number, number] = [-6.4, 6.4];
const TIME = 1.7;
const ACROSS = C.RED;
const OVER = C.TEAL;
const flipColor = (by: Flip) => (by === "opposite" ? ACROSS : OVER);
/** Arc height for a flip between two numbers. */
const arch = (a: number, b: number, by: Flip) => Math.min(by === "opposite" ? 130 : 85, 26 + Math.abs(a - b) * 26);

/** Two buttons, any number: across 0, or top to bottom. */
export function FlipPanel({ numbers, allowOwn, onFound }: PanelProps) {
  const [path, setPath] = useState<FlipStep[]>([{ by: null, at: numbers[0] }]);
  const [shadows, setShadows] = useState(false);
  /** True while (and after) trying to flip 0 top to bottom. */
  const [stuck, setStuck] = useState(false);
  const { t, playing, play, finish } = usePlayhead();

  const now = path[path.length - 1];
  const prev = path[path.length - 2];
  const x = now.at;
  const p = prev && playing && !stuck ? step(t, 0.1, TIME - 0.3) : 1;

  const begin = (at: Num) => {
    finish();
    setStuck(false);
    setPath([{ by: null, at: { ...at } }]);
  };
  const flip = (by: Flip) => {
    const at = by === "opposite" ? opposite(x) : reciprocal(x);
    setStuck(!at);
    if (!at) return play(3, () => onFound(ZERO_FOUND));
    const next = [...path, { by, at }];
    setPath(next);
    play(TIME, () => onFound(flipDiscoveries(next)));
  };

  // Every number visited so far, once each, with labels stepped up where they'd overlap.
  const places = path
    .slice(0, p < 1 ? -1 : undefined)
    .map((s) => s.at)
    .filter((y, i, all) => all.findIndex((z) => same(y, z)) === i)
    .sort((a, b) => val(a) - val(b));
  const lifted: number[] = [];
  places.forEach((y, i) => lifted.push(i > 0 && (val(y) - val(places[i - 1])) * 75 < 46 ? 1 - lifted[i - 1] : 0));

  const v = prev && p < 1 ? val(prev.at) + (val(x) - val(prev.at)) * p : val(x);
  const lift = prev && now.by && p < 1 ? arcLift(arch(val(prev.at), val(x), now.by), p) : 0;
  const over = reciprocal(x);

  let note: string | null = null;
  if (stuck)
    note =
      "Turned over, 0 would be $\\frac{1}{0}$. Is there any number you can multiply by 0 to get 1? The line has nowhere to put it.";
  else if (now.by && prev && p === 1)
    note =
      now.by === "opposite"
        ? `Same distance from 0, on the other side. Add them: $${numTex(prev.at)} + ${termTex(x)} = 0$.`
        : `Top and bottom traded places. Multiply them: $${numTex(prev.at)} \\times ${termTex(x)} = 1$.`;

  return (
    <Page
      starts={<Starts numbers={numbers} current={path[0].at} allowOwn={allowOwn} onPick={begin} />}
      ask={
        allowOwn
          ? "Drag the dot anywhere, then try the two flips. What do you notice?"
          : "Pick a number, then try the two flips. What do you notice?"
      }
      sum={
        <FlipCard
          from={stuck ? x : p < 1 && prev ? prev.at : x}
          by={stuck ? "reciprocal" : p < 1 ? now.by : null}
          p={stuck ? (playing ? step(t, 0.1, 1) - step(t, 1.9, 0.9) : 0) : p < 1 ? p : 0}
          bad={stuck && playing && t > 0.8 && t < 2.2}
        />
      }
      line={
        <NumberLine
          range={RANGE}
          home={null}
          view={[40, 340]}
          label={`Number line. The dot is at ${numText(x)}.`}
          onPick={allowOwn && !playing ? (raw) => begin(nearest(raw)) : undefined}
        >
          {path.slice(1).map((s, i) => {
            const a = val(path[i].at);
            const b = val(s.at);
            const latest = i === path.length - 2;
            // Only the last few arcs, fading, so going round and round stays readable.
            if (!s.by || same(path[i].at, s.at) || i < path.length - 6) return null;
            return (
              <Arc
                key={i}
                from={a}
                to={b}
                height={arch(a, b, s.by)}
                progress={latest ? p : 1}
                color={flipColor(s.by)}
                opacity={latest ? 1 : 0.35}
              />
            );
          })}
          {places.map((y, i) => (
            <g key={numText(y)}>
              <Dot v={val(y)} color={C.GREY} faint />
              {!same(y, x) && <Tag num={y} y={LINE_Y + 72 + lifted[i] * 58} color={C.GREY} />}
            </g>
          ))}
          {shadows && !playing && !isZero(x) && over && (
            <>
              <Dot v={-val(x)} color={ACROSS} faint />
              <Dot v={val(over)} color={OVER} faint />
              <Tag num={opposite(x)} y={LINE_Y - 44} color={ACROSS} opacity={0.75} />
              <Tag num={over} y={LINE_Y - 44} color={OVER} opacity={0.75} />
            </>
          )}
          <Dot v={v} lift={lift} color={C.YELLOW} />
          {p === 1 && (
            <Tag num={x} y={LINE_Y + 72 + (lifted[places.findIndex((y) => same(y, x))] ?? 0) * 58} color={C.YELLOW} />
          )}
        </NumberLine>
      }
      note={note}
      controls={
        <>
          <button className="wb-across" disabled={playing} onClick={() => flip("opposite")}>
            Flip across 0
          </button>
          <button className="wb-over" disabled={playing} onClick={() => flip("reciprocal")}>
            Flip top and bottom
          </button>
          <button disabled={playing || path.length < 2} onClick={() => begin(path[0].at)}>
            Start over
          </button>
          <label className="wb-check">
            <input type="checkbox" checked={shadows} onChange={(e) => setShadows(e.target.checked)} />
            Show where both flips land
          </label>
        </>
      }
    />
  );
}

/** The number written big. `p` runs from 0 (as it is) to 1 (flipped). */
function FlipCard({ from, by, p, bad }: { from: Num; by: Flip | null; p: number; bad: boolean }) {
  // Whole numbers show their hidden bottom only while it matters: when turning over.
  const showBar = from.d > 1 || by === "reciprocal";
  if (!showBar && by === null) return <Tex>{numTex(from, C.YELLOW)}</Tex>;
  const over = by === "reciprocal" ? p : 0;
  const swing = Math.sin(Math.PI * over) * 0.8;
  const minus = by === "opposite" ? (from.n < 0 ? 1 - p : from.n > 0 ? p : 0) : from.n < 0 ? 1 : 0;
  return (
    <span className="wb-card" style={{ color: bad ? C.RED : C.YELLOW }}>
      <span
        className="wb-card-minus"
        style={{
          opacity: minus,
          transform: `translateX(${(1 - minus) * -0.9}em)`,
          color: by === "opposite" ? ACROSS : undefined,
        }}
      >
        −
      </span>
      {showBar ? (
        <span className="wb-card-frac">
          <span style={{ transform: `translate(${swing}em, ${over * 1.31}em)` }}>{Math.abs(from.n)}</span>
          <i />
          <span style={{ transform: `translate(${-swing}em, ${over * -1.31}em)` }}>{from.d}</span>
        </span>
      ) : (
        <span>{Math.abs(from.n)}</span>
      )}
    </span>
  );
}
