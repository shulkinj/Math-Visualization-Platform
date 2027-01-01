import { useEffect, useState } from "react";
import { Tex } from "../../components/Tex";
import { C } from "../../theme/colors";
import {
  addDiscoveries,
  addJump,
  isZero,
  jumpNote,
  nudge,
  numText,
  numTex,
  opposite,
  pieces,
  same,
  termTex,
  val,
  windowFor,
  type Num,
} from "./logic";
import { WhyButton } from "../../components/why";
import { Dot, HOME, Hops, hopper, LINE_Y, NumberLine, signColor, Tag, useSceneWidth } from "./NumberLine";
import { step, usePlayhead } from "./playhead";
import { Page, Starts, Stepper, type PanelProps } from "./shared";

/** Most hops a jump can have. */
const MAX_UNITS = 12;
const TOO_FAR = `${MAX_UNITS} hops is the longest jump here. Home is closer than that.`;
const hopTime = (count: number) => Math.min(0.42, 2.8 / Math.max(1, count));

/** Leave 0, then find the one jump that brings you back. */
export function AddPanel({
  numbers,
  allowOwn,
  showNudge,
  onFound,
  homes,
  onHome,
}: PanelProps & { homes: Num[]; onHome: (x: Num) => void }) {
  const [x, setX] = useState(numbers[0]);
  const [units, setUnits] = useState(0);
  /** The jump on screen, or null while still choosing. */
  const [tried, setTried] = useState<number | null>(null);
  const [past, setPast] = useState<number[]>([]);
  const [hint, setHint] = useState(false);
  /** The walk out from home is over (so it isn't replayed when choosing again). */
  const [arrived, setArrived] = useState(false);
  const { t, playing, play, finish } = usePlayhead();

  const count = Math.abs(x.n);
  const size = 1 / x.d;
  const walk = hopTime(count) * count + 0.5;
  // Runs again for every new start: walk out from home.
  useEffect(() => play(walk, () => setArrived(true)), [x, walk, play]);

  const begin = (next: Num) => {
    setX({ ...next });
    setArrived(false);
    setUnits(0);
    setTried(null);
    setPast([]);
    setHint(false);
  };

  const jumps = tried === null ? 0 : Math.abs(tried);
  const jumpEnd = 0.2 + jumps * hopTime(jumps);
  const land = addJump(x, tried ?? 0);
  const settled = tried !== null && !playing;
  const isHome = settled && isZero(land);

  /** Back to choosing: the last try stays on the line as a faint dot. */
  const rethink = () => {
    if (tried !== null) setPast((p) => [...p.filter((u) => u !== tried), tried].slice(-4));
    setTried(null);
  };
  const choose = (n: number) => {
    rethink();
    setUnits(n);
  };
  const go = () => {
    rethink();
    setTried(units);
    setHint(false);
    const n = Math.abs(units);
    play(0.2 + n * hopTime(n) + 2.4 /* time for the counters to cancel */, () => {
      if (!isZero(addJump(x, units))) return;
      onHome(x);
      onFound(addDiscoveries(x, [...homes, x]));
    });
  };

  const out = arrived ? count : Math.min(count, t / hopTime(count));
  const back = tried === null ? 0 : Math.min(jumps, Math.max(0, (t - 0.2) / hopTime(jumps)));
  const who = tried === null ? hopper(0, Math.sign(x.n) * size, out) : hopper(val(x), Math.sign(tried) * size, back);
  const landed = tried !== null && t >= jumpEnd;
  const shownUnits: Num = { n: tried ?? units, d: x.d };
  const range = windowFor([val(x), val(land), ...past.map((u) => val(addJump(x, u)))]);

  const ask = isZero(x)
    ? "You start at home. Which jump keeps you there?"
    : `You left home and went to $${numTex(x)}$. Pick one jump that takes you back to 0.`;

  return (
    <Page
      starts={<Starts numbers={numbers} current={x} allowOwn={allowOwn} onPick={begin} />}
      ask={ask}
      sum={
        <Tex>
          {`${numTex(x, signColor(x.n))} + ${
            shownUnits.n === 0 && tried === null ? "\\boxed{?}" : termTex(shownUnits, signColor(shownUnits.n))
          } = ${landed ? numTex(land, isZero(land) ? HOME : C.WHITE) : "\\;?"}`}
        </Tex>
      }
      line={
        <NumberLine
          range={range}
          home={0}
          d={x.d}
          label={`Number line. Started at ${numText(x)}${landed ? `, landed at ${numText(land)}` : ""}.`}
        >
          {past.map((u) => (
            <Dot key={u} v={val(addJump(x, u))} color={C.GREY} faint />
          ))}
          <Hops from={0} size={Math.sign(x.n) * size} count={count} progress={out} color={signColor(x.n)} />
          {tried !== null && (
            <g transform="translate(0,-46)">
              <Hops
                from={val(x)}
                size={Math.sign(tried) * size}
                count={jumps}
                progress={back}
                color={signColor(tried)}
              />
            </g>
          )}
          {out >= count && !isZero(x) && <Tag num={x} y={LINE_Y - 128} color={signColor(x.n)} />}
          {landed && !isZero(land) && !same(land, x) && <Tag num={land} y={LINE_Y - 128} color={C.WHITE} />}
          <g transform={back > 0 && !landed ? "translate(0,-46)" : undefined}>
            <Dot v={who.v} lift={who.lift} color={isHome ? HOME : C.WHITE} />
          </g>
          <Chips x={x} units={shownUnits.n} t={tried === null ? 0 : t - jumpEnd} />
        </NumberLine>
      }
      note={settled ? jumpNote(x, tried) : playing && tried !== null ? null : hint ? nudge("add", x) : null}
      controls={
        isHome ? (
          <>
            {!isZero(x) && (
              <button className="primary" onClick={() => begin(opposite(x))}>
                <Tex>{`\\text{What if you start at }{${numTex(opposite(x))}}\\text{?}`}</Tex>
              </button>
            )}
            <NextStart numbers={numbers} x={x} onPick={begin} />
          </>
        ) : playing && tried !== null ? (
          <button onClick={finish}>Skip ahead</button>
        ) : (
          <>
            <Stepper
              words={["← left", "right →"]}
              value={units === 0 ? "no jump yet" : `${pieces(Math.abs(units), x.d)} ${units < 0 ? "left" : "right"}`}
              less={units <= -MAX_UNITS && TOO_FAR}
              more={units >= MAX_UNITS && TOO_FAR}
              onLess={() => choose(units - 1)}
              onMore={() => choose(units + 1)}
              disabled={playing}
            />
            <WhyButton
              className="primary"
              disabled={playing}
              why={units === 0 && !isZero(x) && "Choose a jump first: left or right."}
              onClick={go}
            >
              Jump!
            </WhyButton>
            {showNudge && (
              <button
                className="wb-quiet"
                disabled={playing}
                onClick={() => {
                  rethink();
                  setHint(true);
                }}
              >
                Nudge me
              </button>
            )}
          </>
        )
      }
    />
  );
}

export function NextStart({ numbers, x, onPick }: { numbers: Num[]; x: Num; onPick: (x: Num) => void }) {
  const i = numbers.findIndex((y) => same(x, y));
  const next = numbers[(i + 1) % numbers.length];
  if (same(next, x)) return null;
  return (
    <button onClick={() => onPick(next)}>
      <Tex>{`\\text{Try }{${numTex(next)}}`}</Tex>
    </button>
  );
}

/** Counters: each + piece meets a − piece and they vanish together. `t` is seconds since landing. */
function Chips({ x, units, t }: { x: Num; units: number; t: number }) {
  const count = Math.abs(x.n);
  const others = Math.abs(units);
  const pairs = Math.sign(x.n) * Math.sign(units) < 0 ? Math.min(count, others) : 0;
  const gap = 58;
  const cols = Math.max(count, others, 1);
  const left = useSceneWidth() / 2 - ((cols - 1) * gap) / 2;
  const meet = step(t, 0.1, 0.8);
  const gone = step(t, 1.1, 0.9);
  const row = (n: number, sign: number, top: boolean) =>
    Array.from({ length: n }, (_, i) => {
      const paired = i < pairs;
      const y = (top ? 302 : 362) + (paired ? (top ? 1 : -1) * 18 * meet : 0);
      const color = signColor(sign);
      return (
        <g key={`${top}${i}`} transform={`translate(${left + i * gap},${y})`} opacity={paired ? 1 - gone : 1}>
          <circle r={23} fill={color} fillOpacity={0.22} stroke={color} strokeWidth={2.5} />
          <text textAnchor="middle" y={6} fontSize={x.d === 1 ? 20 : 17} fill={C.WHITE}>
            {numText({ n: sign, d: x.d }).replace(/^(?!−)/, "+")}
          </text>
        </g>
      );
    });
  return (
    <g pointerEvents="none">
      {row(count, Math.sign(x.n), true)}
      {row(others, Math.sign(units), false)}
    </g>
  );
}
