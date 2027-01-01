import { motion } from "motion/react";
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { useStageFont } from "../Stage";
import { MarkedButton, RIGHT_MS, WRONG_MS } from "./MarkedButton";
import "./styles.css";

const FIRST_MS = 1600;
const STEP_MS = 2600;
/** Only the first letter, because a reason can name things, such as "angle ABC". */
const inSentence = (name: string) => name[0].toLowerCase() + name.slice(1);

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
  /** The choices for what went wrong. Only one may be true. `about` says what the name means. */
  reasons: readonly { key: string; name: string; about?: string }[];
  /** Why a reason isn't what went wrong, for a student who found the right step but chose it. */
  notThis?: (reason: string) => string;
  /** Why the step is wrong and what would fix it, shown at the end. */
  explain?: ReactNode;
  /** The big picture above the list, once this many steps have been shown. `picked` is the step just chosen, from 0. */
  scene: (shown: number, picked: number | null) => ReactNode;
  /** Keep the picture in view while the student says what went wrong, when they need it to decide. */
  keepScene?: boolean;
  /** How long each step stays before the next, in ms. Give longer steps longer. */
  stepMs?: number;
  /** Send this answer. Hold the result back when it's right, until `onCheered`. */
  onAnswer: (step: number, reason: string, right: boolean) => void;
  /** The right answer has been celebrated. */
  onCheered: () => void;
}

/** Spot the mistake: a solution plays by itself, then the student picks the wrong step and says what went wrong. Goes in a Stage. */
export function SpotSteps(props: SpotStepsProps) {
  const {
    over,
    start,
    steps,
    wrongStep,
    reason,
    reasons,
    scene,
    onAnswer,
    onCheered,
    keepScene = false,
    stepMs = STEP_MS,
    notThis,
    explain: explained,
  } = props;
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
    const t = window.setTimeout(() => setShown((n) => n + 1), shown === 0 ? FIRST_MS : stepMs);
    return () => window.clearTimeout(t);
  }, [shown, finished, stepMs]);

  const ended = over && cheered;
  const choosing = picked !== null && finished && !ended;
  const ask = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // With the picture still there, the question can start below the edge of a small screen. After an answer it's
    // longer, and there's less room for it.
    if (keepScene && (choosing || ended)) ask.current?.scrollIntoView({ block: "nearest" });
  }, [keepScene, choosing, ended, picked, marking]);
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
    <div className={`practice eqv-spot${choosing && !keepScene ? " choosing" : ""}`} style={{ fontSize: font }}>
      {(!choosing || keepScene) && (
        <div className="eqv-spot-scene">
          {scene(shown, picked)}
          <div className={`eqv-spot-caption${shown === 0 ? " first" : ""}`}>
            {shown === 0 ? "Watch each step. One of them has a mistake." : steps[shown - 1].said}
          </div>
        </div>
      )}
      <div className="eqv-spot-steps">
        <div className="eqv-spot-head">
          <span role="status">
            {ended
              ? `Step ${wrongStep + 1}: ${inSentence(reasons.find((r) => r.key === reason)!.name)}.`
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
              {/* Its color is about the step, not the student's answer: green would say a bad step is right. */}
              <motion.button
                className={
                  found && i === wrongStep ? "found" : triedSteps.includes(i) ? "fine" : i === picked ? "picked" : ""
                }
                animate={
                  marking === null || i !== picked
                    ? { x: 0, scale: 1 }
                    : i === wrongStep
                      ? { scale: [1, 1.03, 1] }
                      : { x: [0, -9, 9, -6, 6, 0] }
                }
                transition={{ duration: 0.45 }}
                aria-pressed={i === picked}
                disabled={!finished || over || marking !== null || triedSteps.includes(i)}
                onClick={() => setPicked(i)}
              >
                <span>
                  {i + 1}. {s.said}
                </span>
                {s.result}
                {found && i === wrongStep ? (
                  <span className="eqv-found">The mistake</span>
                ) : (
                  triedSteps.includes(i) && <span className="eqv-fine-note">This step is fine</span>
                )}
              </motion.button>
            </li>
          ))}
        </ol>
      </div>
      {choosing && (
        <div className="eqv-ask" ref={ask}>
          <p className="eqv-ask-text">What went wrong in step {picked + 1}?</p>
          <div className="eqv-choices">
            {reasons.map(({ key, name, about }) => (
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
                {about ? (
                  <span className="eqv-named">
                    <strong>{name}</strong>
                    <small>{about}</small>
                  </span>
                ) : (
                  name
                )}
              </MarkedButton>
            ))}
          </div>
          {notThis && picked === wrongStep && marking === null && triedReasons.length > 0 && (
            <p className="eqv-not-this" role="status">
              {notThis(triedReasons.at(-1)!)}
            </p>
          )}
        </div>
      )}
      {ended && explained && (
        <div className="eqv-ask eqv-explained" ref={ask} role="status">
          {explained}
        </div>
      )}
    </div>
  );
}
