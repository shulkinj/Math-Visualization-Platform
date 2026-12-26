import { useEffect, useRef, useState } from "react";
import { TexText } from "../../components/Tex";
import { useStageFont, useStageSize } from "../../components/Stage";
import { C } from "../../theme/colors";
import { PiecePair, type PairBar } from "./PiecePair";
import "./intro.css";

const THIRDS: PairBar = { id: "thirds", f: { n: 2, d: 3 } };
const SIXTHS: PairBar = { id: "sixths", f: { n: 4, d: 6 } };
const AGAIN: PairBar = { id: "again", f: { n: 2, d: 3 } };

const STEPS = [
  {
    title: "Start with some pieces",
    text: "This bar is one whole, cut into 3 equal pieces. 2 of them are shaded, so it shows $\\frac{2}{3}$.",
    button: "Split each piece into 2",
  },
  {
    title: "Splitting",
    text: "Splitting cuts every piece into smaller pieces. Now there are more pieces, but the same amount is shaded: $\\frac{2}{3} = \\frac{4}{6}$.",
    button: "Group the pieces in 2s",
  },
  {
    title: "Grouping",
    text: "Grouping joins small pieces into bigger ones. Now there are fewer pieces, but the same amount is shaded: $\\frac{4}{6} = \\frac{2}{3}$.",
    button: "See both together",
  },
  {
    title: "Splitting and grouping undo each other",
    text: "The size and number of the pieces change. The shaded amount never does.",
    button: "Start exploring",
  },
];

/** A short tour of splitting and grouping. The student makes each move, then goes on to the puzzles. */
export function Intro({ onClose }: { onClose: () => void }) {
  const { tall } = useStageSize();
  const font = useStageFont(30, 12);
  const [step, setStep] = useState(0);
  const mainButton = useRef<HTMLButtonElement>(null);
  useEffect(() => mainButton.current?.focus({ preventScroll: true }), []);
  const { title, text, button } = STEPS[step];
  const last = step === STEPS.length - 1;
  const pair = { yTop: 75, yLow: 245, color: C.BLUE, textSize: tall ? 38 : 22 };

  return (
    <div
      className="fx-intro"
      role="dialog"
      aria-label="How splitting and grouping work"
      style={{ fontSize: font }}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
    >
      <div className="fx-intro-top">
        <span>
          {step + 1} of {STEPS.length}
        </span>
        {!last && <button onClick={onClose}>Skip</button>}
      </div>
      <div aria-live="polite" className="fx-intro-words">
        <h2>{title}</h2>
        <TexText>{text}</TexText>
      </div>
      <svg
        className="fx-scene"
        viewBox={tall ? (last ? "0 0 1000 950" : "0 0 1000 380") : "0 0 1000 360"}
        role="img"
        aria-label={title}
      >
        {last && tall ? (
          // One above the other, so the words are big enough to read.
          <>
            <text x={520} y={34} textAnchor="middle" fill={C.WHITE} fontSize={42}>
              Split: more, smaller pieces
            </text>
            <g transform="translate(0 40)">
              <PiecePair {...pair} x={150} width={740} top={THIRDS} low={SIXTHS} k={2} smaller="low" />
            </g>
            <text x={520} y={474} textAnchor="middle" fill={C.WHITE} fontSize={42}>
              Group: fewer, bigger pieces
            </text>
            <g transform="translate(0 480)">
              <PiecePair {...pair} x={150} width={740} top={SIXTHS} low={AGAIN} k={2} smaller="top" />
            </g>
          </>
        ) : last ? (
          <>
            <text x={270} y={24} textAnchor="middle" fill={C.WHITE} fontSize={26}>
              Split: more, smaller pieces
            </text>
            <text x={770} y={24} textAnchor="middle" fill={C.WHITE} fontSize={26}>
              Group: fewer, bigger pieces
            </text>
            <PiecePair {...pair} x={100} width={360} top={THIRDS} low={SIXTHS} k={2} smaller="low" />
            <PiecePair {...pair} x={600} width={360} top={SIXTHS} low={AGAIN} k={2} smaller="top" />
          </>
        ) : (
          <PiecePair
            {...pair}
            x={150}
            width={740}
            top={step === 2 ? SIXTHS : THIRDS}
            low={step === 0 ? null : step === 1 ? SIXTHS : AGAIN}
            k={step === 0 ? null : 2}
            smaller={step === 2 ? "top" : "low"}
            animate
          />
        )}
      </svg>
      <div className="fx-intro-actions">
        {step > 0 && <button onClick={() => setStep(step - 1)}>Back</button>}
        <button ref={mainButton} className="primary" onClick={() => (last ? onClose() : setStep(step + 1))}>
          {button}
        </button>
      </div>
    </div>
  );
}
