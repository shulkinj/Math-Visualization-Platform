import { motion } from "motion/react";
import { useRef, useState, type PointerEvent } from "react";
import { useStageSize } from "../../components/Stage";
import { useWhy } from "../../components/why";
import { C } from "../../theme/colors";
import { Corner, from, type Point } from "./Corner";
import { Handle } from "./Handle";
import { Reason } from "../../components/learn/Reason";
import { turn } from "./regions";
import { S } from "./strings";

const W = S.parallel;
const [LEAST, MOST] = [38, 142];

/** Two lines that never meet, and one that crosses both. The angles match because the ones across from each other do. */
export function ParallelPart({ onDone }: { onDone: () => void }) {
  const { width, height, tall } = useStageSize();
  /** How the crossing line leans, in degrees. */
  const [lean, setLean] = useState(62);
  const [shown, setShown] = useState(0);
  const held = useRef(false);
  const w = Math.max(240, Math.min(tall ? width - 24 : width * 0.5, (tall ? height * 0.46 : height - 90) / 0.8, 580));
  const h = w * 0.8;
  const [top, bottom, mid] = [h * 0.32, h * 0.68, [w / 2, h / 2] as Point];
  const across = (h * 0.18) / Math.tan((lean * Math.PI) / 180);
  const [high, low]: Point[] = [
    [mid[0] + across, top],
    [mid[0] - across, bottom],
  ];
  const reach = Math.min(h / 2 - 20, w / 2 - 20);
  const { say, note } = useWhy();
  const lean_ = (to: number, at: Parameters<typeof say>[1] = document.activeElement!) => {
    setLean(Math.max(LEAST, Math.min(MOST, to)));
    if (to < LEAST || to > MOST) say(S.tooFar, at);
  };
  const drag = (e: PointerEvent<SVGSVGElement>) => {
    if (!held.current) return;
    const box = e.currentTarget.getBoundingClientRect();
    const [x, y] = [e.clientX - box.left - mid[0], box.top + mid[1] - e.clientY];
    // Either end of the line turns it, so only the half turn matters.
    lean_(Math.round(turn((Math.atan2(y, x) * 180) / Math.PI)) % 180, { x: e.clientX, y: e.clientY });
  };
  const drop = () => (held.current = false);
  const corner = { wide: lean, radius: w * 0.12, labelAt: w * 0.2 };

  return (
    <>
      <div className="ays-board">
        {note}
        <svg
          className="ays-lines"
          width={w}
          height={h}
          role="group"
          aria-label={W.picture(lean)}
          onPointerMove={drag}
          onPointerUp={drop}
          onPointerCancel={drop}
        >
          <Corner {...corner} at={high} start={0} color={C.BLUE} name="a" faded={shown === 3} />
          <Corner {...corner} at={high} start={180} color={C.BLUE} name="c" faded={shown === 1} />
          <Corner {...corner} at={low} start={0} color={C.BLUE} name="e" faded={shown === 2} />
          {[top, bottom].map((y) => (
            <g key={y} stroke={C.WHITE} strokeWidth={4} strokeLinecap="round" fill="none">
              <line x1={14} y1={y} x2={w - 14} y2={y} />
              {/* The usual sign that two lines go the same way. */}
              <path d={`M${w * 0.86 - 8} ${y - 8}L${w * 0.86} ${y}L${w * 0.86 - 8} ${y + 8}`} strokeWidth={3} />
            </g>
          ))}
          <line
            x1={from(mid, lean, reach)[0]}
            y1={from(mid, lean, reach)[1]}
            x2={from(mid, lean + 180, reach)[0]}
            y2={from(mid, lean + 180, reach)[1]}
            stroke={C.WHITE}
            strokeWidth={4}
            strokeLinecap="round"
          />
          {shown === 1 && (
            <motion.g
              key={`${lean} ${w}`}
              initial={{ x: 0, y: 0 }}
              animate={{ x: low[0] - high[0], y: low[1] - high[1] }}
              transition={{ duration: 1.6, delay: 0.4, ease: "easeInOut" }}
            >
              <path
                d={`M${from(high, 0, w * 0.26).join(" ")}L${from(high, 180, w * 0.26).join(" ")}`}
                stroke={C.YELLOW}
                strokeWidth={5}
                strokeLinecap="round"
              />
              <path
                d={`M${high.join(" ")}L${from(high, 0, corner.radius).join(" ")}A${corner.radius} ${corner.radius} 0 0 0 ${from(high, lean, corner.radius).join(" ")}Z`}
                fill={C.YELLOW}
                fillOpacity={0.35}
                stroke={C.YELLOW}
                strokeWidth={2.5}
              />
            </motion.g>
          )}
          {[0, 180].map((end) => (
            <Handle
              key={end}
              at={from(mid, lean + end, reach)}
              label={W.end(end ? 2 : 1)}
              value={lean + end}
              onHold={() => (held.current = true)}
              onArrow={(x, y) => lean_(lean + 2 * (y || -x))}
            />
          ))}
        </svg>
      </div>
      <div className="ays-side">
        <p className="ays-question">{W.ask}</p>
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
          <p className="ays-lesson">{W.lesson}</p>
        </Reason>
      </div>
    </>
  );
}
