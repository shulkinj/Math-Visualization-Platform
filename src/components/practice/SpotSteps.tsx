import { useEffect, useEffectEvent, useState, type ReactNode } from "react";
import { useStageFont } from "../Stage";
import { MarkedButton, RIGHT_MS, WRONG_MS } from "./MarkedButton";
import "./styles.css";

const FIRST_MS = 1600;
const STEP_MS = 2600;

export interface SpotStep {
  /** What was done: "Subtract 3 from both sides". */
  said: ReactNode;
  /** What it left. */
  result: ReactNode;
}

export interface SpotStepsProps {
  /** `practice.over`. */
  over: boolean;
  /** What the solution starts from. */
  start: ReactNode;
  steps: readonly SpotStep[];
  /** The place of the wrong step, from 0. */
  wrongStep: number;
  /** What went wrong in it: a key of `reasons`. */
  reason: string;
  /** The choices for what went wrong. Only one may be true. */
  reasons: readonly { key: string; name: string }[];
  /** The big picture above the list, once this many steps have been shown. */
  scene: (shown: number) => ReactNode;
  /** Send this answer. Hold the result back when it's right, until `onCheered`. */
  onAnswer: (step: number, reason: string, right: boolean) => void;
  /** The right answer has been celebrated. */
  onCheered: () => void;
}

/** Spot the mistake: a solution plays by itself, then the student picks the wrong step and says what went wrong. Goes in a Stage. */
export function SpotSteps(props: SpotStepsProps) {
  const { over, start, steps, wrongStep, reason, reasons, scene, onAnswer, onCheered } = props;
  const font = useStageFont(34, 12);
  const [shown, setShown] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [triedSteps, setTriedSteps] = useState<number[]>([]);
  const [triedReasons, setTriedReasons] = useState<string[]>([]);
  /** The reason just chosen, while the step and the reason are marked. */
  const [marking, setMarking] = useState<string | null>(null);
  /** The right answer has been celebrated, so the ending can show. */
  const [cheered, setCheered] = useState(false);
  const finished = shown === steps.length;
  const solved = marking === reason && picked === wrongStep;
  const settle = useEffectEvent(() => {
    if (solved) {
      setCheered(true);
      onCheered();
    } else if (picked !== wrongStep) setPicked(null);
    setMarking(null);
  });
  useEffect(() => {
    if (marking === null) return;
    const t = window.setTimeout(() => settle(), solved ? RIGHT_MS : WRONG_MS);
    return () => window.clearTimeout(t);
  }, [marking, solved]);

  useEffect(() => {
    if (finished) return;
    const t = window.setTimeout(() => setShown((n) => n + 1), shown === 0 ? FIRST_MS : STEP_MS);
    return () => window.clearTimeout(t);
  }, [shown, finished]);

  const ended = over && cheered;
  const choosing = picked !== null && finished && !ended;
  /** The wrong step has been found, though perhaps not explained yet. */
  const found = ended || solved || triedReasons.length > 0;

  const explain = (said: string) => {
    if (picked === null || marking !== null || over) return;
    if (picked === wrongStep && triedReasons.includes(said)) return;
    setMarking(said);
    onAnswer(picked, said, picked === wrongStep && said === reason);
    if (picked !== wrongStep) setTriedSteps((t) => [...t, picked]);
    else if (said !== reason) setTriedReasons((t) => [...t, said]);
  };

  return (
    <div className={`practice eqv-spot${choosing ? " choosing" : ""}`} style={{ fontSize: font }}>
      {!choosing && (
        <div className="eqv-spot-scene">
          {scene(shown)}
          <div className={`eqv-spot-caption${shown === 0 ? " first" : ""}`}>
            {shown === 0 ? "Watch each step. One of them has a mistake." : steps[shown - 1].said}
          </div>
        </div>
      )}
      <div className="eqv-spot-steps">
        <div className="eqv-spot-head">
          <span role="status">
            {ended
              ? `Step ${wrongStep + 1}: ${reasons.find((r) => r.key === reason)!.name.toLowerCase()}.`
              : finished && found
                ? `You found it: step ${wrongStep + 1}.`
                : finished
                  ? "Click the step with the mistake."
                  : "Watch…"}
          </span>
          {finished ? (
            <button disabled={marking !== null} onClick={() => (setShown(0), setPicked(null))}>
              Play again
            </button>
          ) : (
            <button onClick={() => setShown(steps.length)}>Skip to the end</button>
          )}
        </div>
        <ol>
          <li className="eqv-spot-start">
            <span>Start</span>
            {start}
          </li>
          {steps.slice(0, shown).map((s, i) => (
            <li key={i}>
              <MarkedButton
                className={i === picked ? "picked" : ""}
                mark={triedSteps.includes(i) ? "wrong" : found && i === wrongStep ? "right" : null}
                moving={marking !== null && i === picked}
                aria-pressed={i === picked}
                disabled={!finished || over || marking !== null || triedSteps.includes(i)}
                onClick={() => setPicked(i)}
              >
                <span>
                  {i + 1}. {s.said}
                </span>
                {s.result}
              </MarkedButton>
            </li>
          ))}
        </ol>
      </div>
      {choosing && (
        <div className="eqv-ask">
          <p className="eqv-ask-text">What went wrong in step {picked + 1}?</p>
          <div className="eqv-choices">
            {reasons.map(({ key, name }) => (
              <MarkedButton
                key={key}
                // Only the step is marked when that's what is wrong: the reason may well be the right one.
                mark={
                  picked !== wrongStep ? null : triedReasons.includes(key) ? "wrong" : marking === key ? "right" : null
                }
                moving={marking === key}
                disabled={picked === wrongStep && triedReasons.includes(key) && marking === null}
                onClick={() => explain(key)}
              >
                {name}
              </MarkedButton>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
