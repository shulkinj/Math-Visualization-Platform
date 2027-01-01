import { useEffect, useState } from "react";
import { Tex } from "../../components/Tex";
import { WhyButton } from "../../components/why";
import { C } from "../../theme/colors";
import { NextStart } from "./AddPanel";
import {
  applyStretch,
  isZero,
  lowest,
  MAX_COPIES,
  MAX_PART,
  nudge,
  numText,
  numTex,
  ONE,
  reciprocal,
  same,
  stretchDiscoveries,
  stretchNote,
  stretchNum,
  val,
  windowFor,
  type Num,
  type Stretch,
} from "./logic";
import { Dot, HOME, LINE_Y, NumberLine, Tag, useScale } from "./NumberLine";
import { step, usePlayhead } from "./playhead";
import { Product } from "./Product";
import { Page, Starts, Stepper, type PanelProps } from "./shared";

const BAR_H = 46;
const BAR_Y = LINE_Y - 78;
const NOTHING: Stretch = { copies: 1, parts: 1, turn: false };

/** When each part of a stretch starts, in seconds. */
function timing(m: Stretch) {
  const copies = 0.9;
  const cut = copies + (m.copies > 1 ? 0.3 + (m.copies - 1) * 0.5 : 0);
  const keep = cut + (m.parts > 1 ? 1.1 : 0);
  const turn = keep + (m.parts > 1 ? 1 : 0);
  const land = turn + (m.turn ? 1.2 : 0);
  // Then the same thing in numbers.
  const join = land + 0.3;
  const strike = join + 1.3;
  const answer = strike + 1.1;
  return { copies, cut, keep, turn, land, join, strike, answer, total: answer + 0.8 };
}

/** 1 has been stretched into x. Find what turns it back into 1. */
export function MultiplyPanel({
  numbers,
  allowOwn,
  showNudge,
  onFound,
  homes,
  onHome,
}: PanelProps & { homes: Num[]; onHome: (x: Num) => void }) {
  const [x, setX] = useState(numbers[0]);
  const [m, setM] = useState<Stretch>(NOTHING);
  const [tried, setTried] = useState<Stretch | null>(null);
  const [past, setPast] = useState<Num[]>([]);
  const [zeroTries, setZeroTries] = useState(0);
  const [hint, setHint] = useState(false);
  /** 1 has finished changing into x (so it isn't replayed when choosing again). */
  const [arrived, setArrived] = useState(false);
  const { t, playing, play, finish } = usePlayhead();

  // Runs again for every new start: the whole stretches (or shrinks) into x.
  useEffect(() => play(1.6, () => setArrived(true)), [x, play]);

  const begin = (next: Num) => {
    setX({ ...next });
    setArrived(false);
    setM(NOTHING);
    setTried(null);
    setPast([]);
    setHint(false);
  };

  const by = stretchNum(tried ?? m);
  const land = tried ? applyStretch(x, tried) : x;
  const at = timing(tried ?? NOTHING);
  const settled = tried !== null && !playing;
  const isHome = settled && same(land, ONE);
  const idle = m.copies === 1 && m.parts === 1 && !m.turn;
  const way = reciprocal(x);
  /** From 0, no number of copies or parts works, so this doesn't promise one. */
  const most = (limit: string) => `${limit} ${isZero(x) ? "Would more change anything?" : "You won't need more."}`;

  /** Back to choosing: the last try stays on the line as a faint dot. */
  const rethink = () => {
    if (tried) setPast((p) => [...p.filter((y) => !same(y, land)), land].slice(-4));
    setTried(null);
  };
  const choose = (change: Partial<Stretch>) => {
    rethink();
    setM({ ...m, ...change });
  };
  const go = () => {
    rethink();
    setTried(m);
    setHint(false);
    const zeros = zeroTries + (isZero(x) ? 1 : 0);
    setZeroTries(zeros);
    play(timing(m).total, () => {
      const won = same(applyStretch(x, m), ONE);
      if (won) onHome(x);
      onFound(stretchDiscoveries(x, m, won ? [...homes, x] : homes, zeros));
    });
  };

  const range = windowFor(
    [val(x), val(land), tried ? val(x) * tried.copies : 0, ...past.map(val)],
    Math.abs(val(x)) <= 1.5 && !(tried && Math.abs(val(x)) * tried.copies > 2) ? 2 : 3,
  );

  return (
    <Page
      starts={<Starts numbers={numbers} current={x} allowOwn={allowOwn} onPick={begin} />}
      ask={
        isZero(x)
          ? "Home is 1 now. Something squashed it down to $0$. Can you get it back?"
          : `Home is 1 now. Something changed 1 into $${numTex(x)}$. How would you change it back?`
      }
      sum={
        <Product
          x={x}
          by={by}
          blank={!tried && idle}
          stage={!tried ? 0 : t >= at.answer ? 3 : t >= at.strike ? 2 : t >= at.join ? 1 : 0}
        />
      }
      line={
        <NumberLine
          range={range}
          home={1}
          view={[60, 220]}
          d={x.d}
          label={`Number line. Started at ${numText(x)}${settled ? `, landed at ${numText(lowest(land))}` : ""}.`}
        >
          <Whole />
          {past.map((y) => (
            <Dot key={numText(y)} v={val(y)} color={C.GREY} faint />
          ))}
          <Bar x={x} m={tried} t={!tried && arrived ? 99 : t} />
          {tried && t >= at.land && !isZero(land) && (
            <Tag num={lowest(land)} y={BAR_Y - 34} color={same(land, ONE) ? HOME : C.WHITE} />
          )}
          {!tried && (arrived || t > 1.2) && <Tag num={x} y={BAR_Y - 34} color={C.BLUE} />}
        </NumberLine>
      }
      note={
        tried && playing
          ? t < at.copies
            ? `Start with $${numTex(x)}$.`
            : t < at.cut
              ? `Make ${tried.copies} copies.`
              : t < at.turn && tried.parts > 1
                ? `Share it into ${tried.parts} equal parts, and keep one.`
                : t < at.land
                  ? "Turn it over to the other side of 0."
                  : "Now the same thing with numbers."
          : settled
            ? stretchNote(x, tried)
            : hint
              ? nudge("multiply", x)
              : null
      }
      controls={
        isHome ? (
          <>
            {way && !same(way, x) && (
              <button className="primary" onClick={() => begin(way)}>
                <Tex>{`\\text{What if you start at }{${numTex(way)}}\\text{?}`}</Tex>
              </button>
            )}
            <NextStart numbers={numbers} x={x} onPick={begin} />
          </>
        ) : playing && tried ? (
          <button onClick={finish}>Skip ahead</button>
        ) : (
          <>
            <Stepper
              label="Copies"
              words={["−", "+"]}
              value={m.copies}
              less={m.copies <= 1 && "There has to be at least 1 copy."}
              more={m.copies >= MAX_COPIES && most(`${MAX_COPIES} copies is the most here.`)}
              onLess={() => choose({ copies: m.copies - 1 })}
              onMore={() => choose({ copies: m.copies + 1 })}
              disabled={playing}
            />
            <Stepper
              label="Share into"
              words={["−", "+"]}
              value={m.parts}
              less={m.parts <= 1 && "One part is all of it, so it can't be shared into fewer."}
              more={m.parts >= MAX_PART && most(`${MAX_PART} parts is the most here.`)}
              onLess={() => choose({ parts: m.parts - 1 })}
              onMore={() => choose({ parts: m.parts + 1 })}
              disabled={playing}
            />
            <button
              className={m.turn ? "active" : ""}
              aria-pressed={m.turn}
              disabled={playing}
              onClick={() => choose({ turn: !m.turn })}
            >
              Other side of 0 {m.turn ? "✓" : ""}
            </button>
            <WhyButton
              className="primary"
              disabled={playing}
              why={idle && !same(x, ONE) && "Choose what to do first: make copies, share, or turn it over."}
              onClick={go}
            >
              Do it!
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

/** The outline of 1 whole, always there to compare with. */
function Whole() {
  const X = useScale();
  return (
    <rect
      x={X(0)}
      y={BAR_Y}
      width={X(1) - X(0)}
      height={BAR_H}
      fill="none"
      stroke={HOME}
      strokeWidth={2.5}
      strokeDasharray="7 6"
    />
  );
}

/** The bar from 0 to the number: copied, cut, trimmed and turned as time goes on. */
function Bar({ x, m, t }: { x: Num; m: Stretch | null; t: number }) {
  const X = useScale();
  const unit = X(1) - X(0);
  const v = val(x);
  if (!m) {
    // Leaving home: 1 becomes x. Through 0 when x is negative.
    const now = 1 + (v - 1) * step(t, 0.3, 1.1);
    return <Piece x0={X(0)} width={now * unit} cuts={t > 1.3 ? Math.abs(x.n) : 1} color={C.BLUE} />;
  }
  const at = timing(m);
  const w = v * unit;
  const whole = w * m.copies;
  const part = whole / m.parts;
  const cutting = m.parts > 1 ? step(t, at.cut, 0.6) : 0;
  const trimming = m.parts > 1 ? step(t, at.keep, 0.8) : 0;
  // Turning over: a half turn about 0, seen edge-on as the bar passing through no width.
  const turned = m.turn ? 1 - 2 * step(t, at.turn, 1) : 1;
  const show = t >= at.land ? HOME : C.BLUE;
  const color = t >= at.land && !same(applyStretch(x, m), ONE) ? C.YELLOW : show;
  const copyAt = (i: number) => step(t, at.copies + (i - 1) * 0.5, 0.5);
  // Cuts inside what's kept, so its pieces can still be counted.
  const perPart = (Math.abs(x.n) * m.copies) / m.parts;
  return (
    <g>
      {trimming < 1 && (
        <g opacity={1 - trimming}>
          {Array.from({ length: m.copies }, (_, i) => {
            const p = i === 0 ? 1 : copyAt(i);
            if (p <= 0) return null;
            return (
              <g key={i} opacity={p}>
                <Piece x0={X(0) + w * (i - 1 + p)} width={w} cuts={Math.abs(x.n)} color={C.BLUE} />
              </g>
            );
          })}
        </g>
      )}
      {m.parts > 1 &&
        trimming < 1 &&
        Array.from({ length: m.parts + 1 }, (_, i) => (
          <line
            key={i}
            x1={X(0) + part * i}
            x2={X(0) + part * i}
            y1={BAR_Y + BAR_H / 2 - (BAR_H / 2 + 12) * cutting}
            y2={BAR_Y + BAR_H / 2 + (BAR_H / 2 + 12) * cutting}
            stroke={C.YELLOW}
            strokeWidth={3.5}
            opacity={(1 - trimming) * (cutting > 0 ? 1 : 0)}
          />
        ))}
      {(m.parts > 1 ? trimming > 0 : t >= at.turn) && (
        <Piece
          x0={X(0)}
          width={part * turned}
          cuts={Number.isInteger(perPart) ? Math.max(1, perPart) : 1}
          color={color}
        />
      )}
      {t >= at.land && <Dot v={val(applyStretch(x, m))} color={color} />}
    </g>
  );
}

/** One stretch of bar. A negative width runs to the left. */
function Piece({ x0, width, cuts, color }: { x0: number; width: number; cuts: number; color: string }) {
  const w = Math.abs(width);
  const left = width < 0 ? x0 + width : x0;
  return (
    <g>
      <rect
        x={left}
        y={BAR_Y}
        width={w}
        height={BAR_H}
        fill={color}
        fillOpacity={0.65}
        stroke={C.WHITE}
        strokeWidth={2}
      />
      {w / cuts > 5 &&
        Array.from({ length: cuts - 1 }, (_, i) => (
          <line
            key={i}
            x1={left + (w * (i + 1)) / cuts}
            x2={left + (w * (i + 1)) / cuts}
            y1={BAR_Y}
            y2={BAR_Y + BAR_H}
            stroke={C.WHITE}
            strokeWidth={1.3}
          />
        ))}
    </g>
  );
}
