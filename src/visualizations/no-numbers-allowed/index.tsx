import { MotionConfig } from "motion/react";
import { useMemo, useState } from "react";
import {
  ConstructionBoard,
  namesFor,
  NextMove,
  StepList,
  Toolbar,
  useConstruction,
  type Construction,
} from "../../components/constructions";
import { Stage, useStageFont, useStageSize } from "../../components/Stage";
import { alwaysHolds, gap, givenCount, slipIn } from "../../core/constructions";
import { defineVisualization } from "../../core/defineVisualization";
import meta from "./meta";
import { S } from "./strings";
import { equalSides, placeOf, REACH, segmentStart } from "./tasks";
import "./styles.css";

const params = {} as const;

function NoNumbersAllowed() {
  return (
    <Stage>
      <MotionConfig reducedMotion="user">
        <Triangle />
      </MotionConfig>
    </Stage>
  );
}

/** One segment after another, each to be made into an equal-sided triangle. */
function Triangle() {
  const [seed, setSeed] = useState(7);
  const font = useStageFont(36, 15);
  return (
    <div className="nna-root" style={{ fontSize: font }}>
      <Build key={seed} seed={seed} onAgain={() => setSeed(seed + 1)} />
    </div>
  );
}

function Build({ seed, onAgain }: { seed: number; onAgain: () => void }) {
  const { width, height, tall } = useStageSize();
  const start = useMemo(() => segmentStart(seed), [seed]);
  const c = useConstruction(start);
  const [picking, setPicking] = useState(false);
  /** The corner pointed to, with the steps it was sent with. Changing the steps takes it back. */
  const [sent, setSent] = useState<{ id: number; steps: number } | null>(null);
  const corner = sent && sent.steps === c.steps.length && placeOf(c.figure, sent.id) ? sent.id : null;
  const right = corner !== null && alwaysHolds(c.start, c.steps, [corner], equalSides, seed);
  const slip = corner !== null && !right ? slipIn(c.start, c.steps, [corner], equalSides, seed) : null;
  const made = c.steps.length > 0;

  const board: [number, number] = tall
    ? [width - 20, Math.max(330, Math.min(width - 20, height * 0.56))]
    : [Math.min(width * 0.56, 760), height - 124];
  return (
    <div className="nna-play">
      <div className="nna-board" style={{ width: board[0] }}>
        <Toolbar construction={c} disabled={picking} />
        <ConstructionBoard
          construction={c}
          size={board}
          reach={REACH}
          label={S.board}
          outline={corner === null ? undefined : [0, 1, corner]}
          onPick={
            picking
              ? (id) => {
                  // Pointing at a crossing makes it a point, which is one more step.
                  setSent({ id, steps: Math.max(c.steps.length, id - givenCount(c.start) + 1) });
                  setPicking(false);
                  c.setTool("move");
                }
              : undefined
          }
        />
      </div>
      <div className="nna-side">
        <h2>{S.ask}</h2>
        <p className="nna-about">{S.about}</p>
        {picking ? (
          <div className="ruler-next">
            <p role="status">{S.point}</p>
          </div>
        ) : (
          <NextMove construction={c} />
        )}
        {corner !== null && (
          <>
            <Sides construction={c} corner={corner} />
            <p role="status" className={`pz-said ${right ? "right-tone" : "wrong-tone"}`}>
              {right && <span className="nna-tick">✓ </span>}
              {right ? S.right : slip ? S.wrong[slip] : S.notIt}
            </p>
          </>
        )}
        <div className="nna-row">
          {picking ? (
            <button type="button" onClick={() => setPicking(false)}>
              {S.back}
            </button>
          ) : right ? (
            <button type="button" className="primary" onClick={onAgain}>
              {S.again}
            </button>
          ) : (
            <button
              type="button"
              className="primary"
              disabled={!made}
              onClick={() => {
                setSent(null);
                setPicking(true);
              }}
            >
              {S.done}
            </button>
          )}
        </div>
        <StepList construction={c} />
      </div>
    </div>
  );
}

/** The three sides laid flat, one under another, so they can be compared without a number. */
function Sides({ construction: c, corner }: { construction: Construction; corner: number }) {
  const { letter } = namesFor(c.start, c.steps);
  const sides = [
    [0, 1],
    [0, corner],
    [1, corner],
  ].map(([a, b]) => {
    const [p, q] = [placeOf(c.figure, a), placeOf(c.figure, b)];
    return { name: S.side(letter(a), letter(b)), long: p && q ? gap(p, q) : 0 };
  });
  return (
    <figure className="nna-sides" aria-label={S.sides}>
      {sides.map(({ name, long }) => (
        <div key={name}>
          <span>{name}</span>
          <i style={{ width: `${Math.min(100, (long / (2 * REACH)) * 100)}%` }} />
        </div>
      ))}
    </figure>
  );
}

export default defineVisualization({ meta, params, Component: NoNumbersAllowed });
