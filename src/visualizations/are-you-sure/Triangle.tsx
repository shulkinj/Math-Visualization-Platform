import { useRef, useState, type PointerEvent } from "react";
import { Walkthrough } from "../../components/puzzles";
import { useStageSize } from "../../components/Stage";
import { useWhy } from "../../components/why";
import { C } from "../../theme/colors";
import { Corner, from, type Point } from "./Corner";
import { Handle } from "./Handle";
import { Reason } from "../../components/learn/Reason";
import { S, TRIANGLE_WALK } from "./strings";

const W = S.triangle;
const radians = (a: number) => (a * Math.PI) / 180;
/** How tall a triangle with these bottom angles is, and how far along its top is, when its bottom side is 1 long. */
const topOf = (a: number, b: number) => {
  const [p, q] = [1 / Math.tan(radians(a)), 1 / Math.tan(radians(b))];
  return { along: p / (p + q), tall: 1 / (p + q) };
};
/** Whole degrees only, so the three numbers shown always add up. */
function fits(a: number, b: number): boolean {
  if (Math.min(a, b) < 25 || 180 - a - b < 25) return false;
  const { along, tall } = topOf(a, b);
  return tall > 0.28 && tall < 0.84 && along > -0.12 && along < 1.12;
}

/** Any triangle's angles make a straight line, once a line goes through its top. */
export function TrianglePart({ onDone }: { onDone: () => void }) {
  const { width, height, tall: upright } = useStageSize();
  /** The two bottom angles. The top one is what they leave. */
  const [[a, b], setAngles] = useState<readonly [number, number]>([58, 47]);
  const [shown, setShown] = useState(0);
  const held = useRef(false);
  const w = Math.max(
    240,
    Math.min(upright ? width - 24 : width * 0.5, (upright ? height * 0.46 : height - 90) / 0.8, 580),
  );
  const h = w * 0.8;
  const base = w * 0.72;
  const [left, right]: Point[] = [
    [w * 0.14, h * 0.9],
    [w * 0.86, h * 0.9],
  ];
  const { along, tall } = topOf(a, b);
  const top: Point = [left[0] + along * base, left[1] - tall * base];
  const c = 180 - a - b;
  const { say, note } = useWhy();
  const move = (x: number, y: number, at: Parameters<typeof say>[1] = document.activeElement!) => {
    const next = [x, y] as const;
    if (fits(...next)) setAngles(next);
    else say(S.tooFar, at);
  };
  const drag = (e: PointerEvent<SVGSVGElement>) => {
    if (!held.current) return;
    const box = e.currentTarget.getBoundingClientRect();
    const [x, y] = [e.clientX - box.left, left[1] - (e.clientY - box.top)];
    const angle = (run: number) => Math.round((Math.atan2(y, run) * 180) / Math.PI);
    move(angle(x - left[0]), angle(right[0] - x), { x: e.clientX, y: e.clientY });
  };
  const drop = () => (held.current = false);
  const size = { radius: w * 0.1, labelAt: w * 0.1 + 38 };
  const A = { ...size, wide: a, color: C.BLUE, name: "a" };
  const B = { ...size, wide: b, color: C.PINK, name: "b", arcs: 2 as const };
  const side = (p: Point, q: Point, lit: boolean) => (
    <line
      x1={p[0]}
      y1={p[1]}
      x2={q[0]}
      y2={q[1]}
      stroke={lit ? C.YELLOW : C.WHITE}
      strokeWidth={lit ? 6 : 4}
      strokeLinecap="round"
    />
  );

  return (
    <>
      <div className="ays-board">
        {note}
        <svg
          className="ays-lines"
          width={w}
          height={h}
          role="group"
          aria-label={W.picture(a, b, c)}
          onPointerMove={drag}
          onPointerUp={drop}
          onPointerCancel={drop}
        >
          <Corner {...A} at={left} start={0} faded={shown === 3} />
          <Corner {...B} at={right} start={180 - b} faded={shown === 2} />
          <Corner
            {...size}
            at={top}
            start={180 + a}
            wide={c}
            color={C.GREEN}
            arcs={3}
            name="c"
            faded={shown === 2 || shown === 3}
          />
          {shown >= 2 && <Corner {...A} at={top} start={180} bare faded={shown === 3} />}
          {shown >= 3 && <Corner {...B} at={top} start={360 - b} bare />}
          {shown >= 1 && (
            <line
              x1={8}
              y1={top[1]}
              x2={w - 8}
              y2={top[1]}
              stroke={C.YELLOW}
              strokeWidth={shown === 1 || shown === 4 ? 6 : 4}
              strokeDasharray={shown === 4 ? undefined : "10 7"}
              strokeLinecap="round"
            />
          )}
          {side(left, right, false)}
          {side(left, top, shown === 2)}
          {side(right, top, shown === 3)}
          <Handle
            at={from(top, 0, 0)}
            label={W.top}
            value={c}
            says={W.picture(a, b, c)}
            onHold={() => (held.current = true)}
            onArrow={(x, y) => move(a - x + y, b + x + y)}
          />
        </svg>
        <p className="ays-total" role="status">
          {a}° + {b}° + {c}° = {a + b + c}°
        </p>
      </div>
      <div className="ays-side">
        <p className="ays-question plain">{W.ask}</p>
        <p>{W.how}</p>
        <p className="ays-use">{W.uses}</p>
        <Reason
          steps={W.steps}
          shown={shown}
          words={S.reason}
          onShow={(n) => {
            setShown(n);
            if (n === W.steps.length) onDone();
          }}
        >
          <Walkthrough steps={TRIANGLE_WALK} />
        </Reason>
      </div>
    </>
  );
}
