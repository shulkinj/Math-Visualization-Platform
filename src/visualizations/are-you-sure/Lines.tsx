import { useRef, useState, type PointerEvent } from "react";
import { useStageSize } from "../../components/Stage";
import { useWhy } from "../../components/why";
import { C } from "../../theme/colors";
import { Corner, from } from "./Corner";
import { Handle } from "./Handle";
import { Reason } from "../../components/learn/Reason";
import { turn } from "./regions";
import { S } from "./strings";

const W = S.lines;
/** The smallest angle between the lines, in degrees, so there's room for its label. */
const LEAST = 25;
const COLORS = { a: C.BLUE, b: C.PINK, c: C.BLUE, d: C.PINK } as const;
type Letter = keyof typeof COLORS;

/** The angle between two lines, from 0 to 180. */
const between = ([p, q]: readonly [number, number]) => turn(q - p) % 180;
const isOpen = (lines: readonly [number, number]) => between(lines) >= LEAST && between(lines) <= 180 - LEAST;

/** Two crossing lines to turn. Whole degrees, so the numbers shown always add up. */
export function LinesPart({ onDone }: { onDone: () => void }) {
  const { width, height, tall } = useStageSize();
  const [lines, setLines] = useState<readonly [number, number]>([18, 74]);
  /** How much of the reason is showing. */
  const [shown, setShown] = useState(0);
  const held = useRef<{ line: 0 | 1; end: 0 | 1 } | null>(null);
  const size = Math.max(
    230,
    Math.min(tall ? Math.min(width - 24, height * 0.48) : Math.min(width * 0.48, height - 90), 560),
  );
  const [mid, r] = [size / 2, size / 2 - 26];
  const at = (angle: number, far: number) => from([mid, mid], angle, far);
  const { say, note } = useWhy();
  const turnTo = (line: 0 | 1, to: number, at: Parameters<typeof say>[1] = document.activeElement!) => {
    const next = (line ? [lines[0], turn(to)] : [turn(to), lines[1]]) as [number, number];
    if (isOpen(next)) setLines(next);
    else say(S.tooFar, at);
  };
  const [p] = lines;
  const wide = between(lines);
  // From p round to q's line, then on. a and c are across from each other, and so are b and d.
  const corners: Record<Letter, [from: number, by: number]> = {
    a: [p, wide],
    b: [p + wide, 180 - wide],
    c: [p + 180, wide],
    d: [p + 180 + wide, 180 - wide],
  };
  /** The angles each step talks about, and the straight line they fill. */
  const lit: readonly Letter[] = [[], ["a", "b"], ["b", "c"], ["a", "c"]][shown] as Letter[];
  const straight = shown === 1 ? 0 : shown === 2 ? 1 : null;

  const drag = (e: PointerEvent<SVGSVGElement>) => {
    if (!held.current) return;
    const box = e.currentTarget.getBoundingClientRect();
    const angle =
      (Math.atan2(box.top + box.height / 2 - e.clientY, e.clientX - box.left - box.width / 2) * 180) / Math.PI;
    turnTo(held.current.line, Math.round(angle) + (held.current.end ? 180 : 0), { x: e.clientX, y: e.clientY });
  };
  const drop = () => (held.current = null);

  return (
    <>
      <div className="ays-board">
        {note}
        <svg
          className="ays-lines"
          width={size}
          height={size}
          role="group"
          aria-label={W.picture(wide, 180 - wide)}
          onPointerMove={drag}
          onPointerUp={drop}
          onPointerCancel={drop}
        >
          {(Object.keys(corners) as Letter[]).map((k) => {
            const [start, by] = corners[k];
            return (
              <Corner
                key={k}
                at={[mid, mid]}
                start={start}
                wide={by}
                radius={r * 0.3}
                labelAt={r * (by < 45 ? 0.62 : 0.52)}
                color={COLORS[k]}
                arcs={k === "b" || k === "d" ? 2 : 1}
                name={k}
                faded={shown > 0 && !lit.includes(k)}
              />
            );
          })}
          {lines.map((angle, i) => {
            const [[x1, y1], [x2, y2]] = [at(angle, r), at(angle + 180, r)];
            const on = straight === i;
            return (
              <line
                key={i}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={on ? C.YELLOW : C.WHITE}
                strokeWidth={on ? 7 : 4}
                strokeLinecap="round"
              />
            );
          })}
          {([0, 1] as const).flatMap((line) =>
            ([0, 1] as const).map((end) => (
              <Handle
                key={`${line}${end}`}
                at={from([mid, mid], lines[line] + 180 * end, r)}
                label={W.end(line ? "Second" : "First", end + 1)}
                value={turn(lines[line] + 180 * end)}
                onHold={() => (held.current = { line, end })}
                onArrow={(x, y) => turnTo(line, lines[line] + 2 * (y || -x))}
              />
            )),
          )}
        </svg>
      </div>
      <div className="ays-side">
        <p className="ays-question">{W.ask}</p>
        <p>{W.how}</p>
        <Reason
          steps={W.steps}
          shown={shown}
          words={S.reason}
          onShow={(n) => {
            setShown(n);
            if (n === W.steps.length) onDone();
          }}
        >
          <p className="ays-lesson">{W.lesson}</p>
        </Reason>
      </div>
    </>
  );
}
