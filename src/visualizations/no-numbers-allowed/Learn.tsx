import { useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Compass,
  ConstructionBoard,
  SameLength,
  SquareCorner,
  toPixels,
  useConstruction,
} from "../../components/constructions";
import { Reason } from "../../components/learn/Reason";
import { Walkthrough } from "../../components/puzzles";
import type { Start, XY } from "../../core/constructions";
import { Challenge } from "./Challenge";
import { Layout, useBoardSize } from "./Layout";
import { Sides, sidesOf } from "./Sides";
import { EYE_WALK, HALF_WALK, S, WHY_WALK } from "./strings";
import {
  ANGLE,
  AROUND,
  carryOff,
  crossingsOf,
  equalSides,
  HALF,
  halvesAngle,
  markAt,
  middle,
  placeOf,
  REACH,
  ROUND,
  segmentStart,
  TRIANGLE,
  walkSteps,
} from "./tasks";

export { WidthPart } from "./Width";

interface PartProps {
  onDone: () => void;
}

/** A corner placed by eye. Then the page moves another corner, and the sides stop matching. */
export function EyePart({ onDone }: PartProps) {
  const W = S.eye;
  const start = useMemo(() => segmentStart(3), []);
  const c = useConstruction(start, { tool: "point" });
  const size = useBoardSize(1);
  const still = useReducedMotion();
  const [stage, setStage] = useState<"place" | "moving" | "broke">("place");
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const placed = c.steps.length > 0;
  const { tool, setTool } = c;
  useEffect(() => {
    // One corner is enough, so the next thing to do is adjust it.
    if (placed && tool === "point") setTool("move");
    if (!placed && tool === "move") setTool("point");
  }, [placed, tool, setTool]);

  const corner = start.points.length + start.shapes.length;
  const long = placed ? sidesOf(c, corner) : [];
  const most = long.reduce((a, b) => (b.long > a.long ? b : a), { name: "", long: 0 });
  const close = placed && most.long < 1.12 * Math.min(...long.map((s) => s.long));

  const breakIt = () => {
    const [from, at] = [c.start.points[1], placeOf(c.figure, corner)];
    if (!at) return;
    const to = carryOff(c.start.points, at);
    c.hold();
    if (still) {
      c.move(1, to, true);
      return setStage("broke");
    }
    setStage("moving");
    const begun = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, now - begun) / 1800);
      const eased = t * t * (3 - 2 * t);
      c.move(1, [from[0] + eased * (to[0] - from[0]), from[1] + eased * (to[1] - from[1])], true);
      if (t < 1) frame.current = requestAnimationFrame(step);
      else setStage("broke");
    };
    frame.current = requestAnimationFrame(step);
  };
  const again = () => {
    c.clear?.();
    setStage("place");
  };
  return (
    <Layout
      ask={W.ask}
      about={W.about}
      picture={
        <div inert={stage === "moving"}>
          <ConstructionBoard
            construction={c}
            size={size}
            reach={REACH}
            label={S.board}
            outline={placed ? [0, 1, corner] : undefined}
          />
        </div>
      }
    >
      <div className="ruler-next">
        <p role="status">
          {!placed ? W.place : stage === "place" ? W.adjust : stage === "moving" ? W.moving : W.broke}
        </p>
      </div>
      {placed && <Sides construction={c} corner={corner} />}
      {placed && stage === "place" && (
        <>
          {!close && <p>{W.longest(most.name)}</p>}
          <button type="button" className="primary" disabled={!close} onClick={breakIt}>
            {W.done}
          </button>
        </>
      )}
      {stage === "broke" && (
        <>
          <Walkthrough steps={EYE_WALK} onSolved={(step) => step !== null && onDone()} />
          <button type="button" onClick={again}>
            {W.again}
          </button>
        </>
      )}
    </Layout>
  );
}

export function CirclesPart({ onDone }: PartProps) {
  const W = S.circles;
  const [seed, setSeed] = useState(7);
  const start = useMemo(() => segmentStart(seed), [seed]);
  return (
    <Challenge
      key={seed}
      start={start}
      seed={seed}
      goal={equalSides}
      words={W}
      onRight={onDone}
      outline={(corner) => [0, 1, corner]}
      compare={(c, corner) => <Sides construction={c} corner={corner} />}
    >
      <p className="nna-lesson">{W.lesson}</p>
      <button type="button" onClick={() => setSeed(seed + 1)}>
        {W.again}
      </button>
    </Challenge>
  );
}

export function WhyPart({ onDone }: PartProps) {
  const W = S.why;
  const { start, steps, corner } = TRIANGLE;
  const c = useConstruction(start, { steps, tool: "move" });
  const size = useBoardSize(0);
  const [asked, setAsked] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);
  const [a, b, top] = [0, 1, corner].map((id) => placeOf(c.figure, id));
  // The sides each answer is about.
  const same: (readonly [XY, XY])[] =
    !a || !b || !top
      ? []
      : asked === 0
        ? [
            [a, b],
            [a, top],
          ]
        : asked === 1
          ? [
              [a, b],
              [b, top],
            ]
          : asked === 2
            ? [
                [a, b],
                [a, top],
                [b, top],
              ]
            : [];
  return (
    <Layout
      ask={W.ask}
      about={W.about}
      picture={
        <ConstructionBoard
          construction={c}
          size={size}
          reach={REACH}
          label={S.board}
          outline={[0, 1, corner]}
          extra={(lens) => <SameLength lens={lens} pairs={same} />}
        />
      }
    >
      <Walkthrough
        steps={WHY_WALK}
        onSolved={(step) => {
          setAsked(step);
          if (step !== WHY_WALK.length - 1) return;
          setFinished(true);
          onDone();
        }}
      />
      {finished && <p className="nna-lesson">{W.lesson}</p>}
    </Layout>
  );
}

export function HalfPart({ onDone }: PartProps) {
  const W = S.half;
  const [shown, setShown] = useState(0);
  return (
    <Challenge
      start={HALF}
      seed={11}
      goal={middle}
      words={W}
      onRight={onDone}
      extra={(c, answer, lens) => {
        const [a, b, half] = [0, 1, answer].map((id) => placeOf(c.figure, id)!);
        const far = crossingsOf(c.figure, 3, 4);
        const pairs = far.flatMap((x): [XY, XY][] => [
          [a, x],
          [b, x],
        ]);
        return (
          <>
            {shown > 0 && shown < 3 && <SameLength lens={lens} pairs={pairs} />}
            {shown === 3 && (
              <>
                <SameLength
                  lens={lens}
                  pairs={[
                    [a, half],
                    [b, half],
                  ]}
                />
                {far[0] && <SquareCorner lens={lens} at={half} towards={far[0]} />}
              </>
            )}
          </>
        );
      }}
    >
      <Reason steps={W.steps} shown={shown} onShow={setShown} words={S.reasonWords}>
        <p className="nna-lesson">{W.lesson}</p>
        <Walkthrough steps={HALF_WALK} />
      </Reason>
    </Challenge>
  );
}

export function WalkPart({ onDone }: PartProps) {
  const W = S.walk;
  const size = useBoardSize(0);
  const [guess, setGuess] = useState<string | null>(null);
  const [walked, setWalked] = useState(0);
  const [start, setStart] = useState<Start>(ROUND);
  const [shown, setShown] = useState(0);
  const [joined, setJoined] = useState<"all" | "other" | null>(null);
  const there = walked === AROUND;
  const marks = Array.from({ length: AROUND }, (_, i) => markAt(i));
  const outline =
    shown === 1 || shown === 2
      ? [0, 1, markAt(1)]
      : joined === "all"
        ? marks
        : joined === "other"
          ? marks.filter((_, i) => i % 2 === 0)
          : undefined;
  return (
    <Layout
      ask={W.ask}
      about={W.about}
      picture={
        <Walked
          key={walked}
          start={start}
          onMoved={setStart}
          count={walked}
          size={size}
          outline={outline}
          fan={shown === 3}
        />
      }
    >
      {!guess ? (
        <>
          <p>{W.guess}</p>
          <div className="nna-row" role="group" aria-label={W.guess}>
            {W.guesses.map((g) => (
              <button key={g} type="button" onClick={() => setGuess(g)}>
                {g}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <p role="status">{there ? W.there : walked === 0 ? W.kept : W.count(walked)}</p>
          <div className="nna-row">
            {!there && (
              <button
                type="button"
                className="primary"
                onClick={() => {
                  setWalked(walked + 1);
                  if (walked + 1 === AROUND) onDone();
                }}
              >
                {W.step}
              </button>
            )}
            {walked > 0 && (
              <button
                type="button"
                onClick={() => {
                  setWalked(0);
                  setShown(0);
                  setJoined(null);
                }}
              >
                {W.again}
              </button>
            )}
          </div>
        </>
      )}
      {there && (
        <>
          <Reason
            steps={W.steps}
            shown={shown}
            words={S.reasonWords}
            onShow={(n) => {
              setShown(n);
              setJoined(null);
            }}
          >
            <p className="nna-lesson">{W.lesson}</p>
          </Reason>
          <p>{W.join}</p>
          <div className="nna-row" role="group" aria-label={W.join}>
            {(["all", "other"] as const).map((way) => (
              <button
                key={way}
                type="button"
                aria-pressed={joined === way}
                onClick={() => {
                  setJoined(joined === way ? null : way);
                  setShown(0);
                }}
              >
                {W[way]}
              </button>
            ))}
          </div>
          <p role="status">{joined && (joined === "all" ? W.allSays : W.otherSays)}</p>
        </>
      )}
    </Layout>
  );
}

interface WalkedProps {
  start: Start;
  onMoved: (start: Start) => void;
  count: number;
  size: [number, number];
  outline?: readonly number[];
  /** Joins every mark to the center. */
  fan: boolean;
}
/** The circle after some steps around it, with the compass where the last step left it. */
function Walked({ start, onMoved, count, size, outline, fan }: WalkedProps) {
  const [steps] = useState(() => walkSteps(start, count));
  const c = useConstruction(start, { steps, tool: "move" });
  const at = (n: number) => placeOf(c.figure, markAt(n % AROUND));
  const moved = c.start;
  // The next step starts from wherever the circle was dragged to.
  useEffect(() => onMoved(moved), [moved, onMoved]);
  const hub = placeOf(c.figure, 0)!;
  const marks = Array.from({ length: AROUND }, (_, i) => at(i));
  const resting = outline !== undefined || fan;
  return (
    <ConstructionBoard
      construction={c}
      size={size}
      reach={REACH}
      label={S.board}
      outline={outline}
      extra={(lens) => {
        const [needle, pencil] = count === 0 ? [hub, at(0)] : [at(count - 1), at(count)];
        return (
          <>
            {fan &&
              marks.map((mark, i) => {
                const next = marks[(i + 1) % AROUND];
                if (!mark || !next) return null;
                const corners = [hub, mark, next].map((p) => toPixels(lens, p).join(","));
                return <polygon key={i} className="ruler-outline" points={corners.join(" ")} />;
              })}
            {!resting && needle && pencil && (
              <Compass needle={toPixels(lens, needle)} pencil={toPixels(lens, pencil)} />
            )}
          </>
        );
      }}
    />
  );
}

export function AnglePart({ onDone }: PartProps) {
  const W = S.angle;
  const [shown, setShown] = useState(0);
  return (
    <Challenge start={ANGLE} seed={13} goal={halvesAngle} words={W} onRight={onDone}>
      <Reason steps={W.steps} shown={shown} onShow={setShown} words={S.reasonWords}>
        <p className="nna-lesson">{W.lesson}</p>
      </Reason>
    </Challenge>
  );
}
