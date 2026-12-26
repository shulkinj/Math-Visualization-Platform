import { MotionConfig, motion } from "motion/react";
import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from "react";
import { EquationView, type EquationSolver } from "../equation";
import { Stage, useStageFont, useStageSize } from "../Stage";
import { Tex, TexText } from "../Tex";
import {
  codeOf,
  equationTex,
  shortestPath,
  sideTex,
  type Equation,
  type MoveCode,
  type MoveResult,
  type ParseResult,
  type Tag,
} from "../../core/algebra";
import { smooth } from "../../core/animation";
import { hashString, shuffle, streamFor } from "../../core/math/random";
import type { PracticeProps } from "../../core/practice";
import {
  equationText,
  playSteps,
  trapsFor,
  WRONG_STEPS,
  type EquationMistake,
  type Question,
  type SolvingProblem,
  type SolvingResponse,
  type WrongStep,
} from "../../core/solving";

/* ---------------------------------------------------------------- Explore: questions once it's solved */

/** How long a right or wrong answer is shown before moving on, in ms. */
export const RIGHT_MS = 1100;
export const WRONG_MS = 800;
/** Shorter for a move, because the equation is about to show the result. */
const CHOSEN_MS = 550;

/**
 * One question at a time. A wrong answer is sent at once, and asked again. Once every question is right, all the
 * answers are sent, and `onCheered` follows when the last animation is over.
 */
export function Questions({
  questions,
  heading,
  mistakes,
  onAnswers,
  onCheered,
}: {
  questions: Question[];
  /** Shown instead of "Question 1 of 2". */
  heading?: string;
  mistakes: Readonly<Record<string, EquationMistake>>;
  onAnswers: (answers: number[]) => void;
  onCheered: () => void;
}) {
  /** The right answers so far. */
  const [answers, setAnswers] = useState<number[]>([]);
  /** Wrong choices for this question. */
  const [tried, setTried] = useState<number[]>([]);
  /** The choice being marked right or wrong. */
  const [marking, setMarking] = useState<number | null>(null);
  const at = Math.min(answers.length, questions.length - 1);
  const { text, choices } = questions[at];
  const right = marking !== null && !choices[marking].mistake;
  const lastWrong = tried.at(-1);
  const nudge = lastWrong === undefined ? undefined : mistakes[choices[lastWrong].mistake!].student;

  const choose = (choice: number) => {
    if (marking !== null || answers.length === questions.length || tried.includes(choice)) return;
    setMarking(choice);
    const next = [...answers, choice];
    if (choices[choice].mistake) {
      setTried((t) => [...t, choice]);
      onAnswers(next);
    } else if (next.length === questions.length) onAnswers(next);
  };

  const settle = useEffectEvent(() => {
    if (right && at + 1 === questions.length) return onCheered();
    if (right) {
      setAnswers((a) => [...a, marking!]);
      setTried([]);
    }
    setMarking(null);
  });
  useEffect(() => {
    if (marking === null) return;
    const t = window.setTimeout(() => settle(), right ? RIGHT_MS : WRONG_MS);
    return () => window.clearTimeout(t);
  }, [marking, right]);

  // On a phone, the tip can be below the fold.
  const said = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (nudge) said.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [nudge, lastWrong]);

  return (
    <motion.div
      key={at}
      className="eqv-ask"
      initial={{ opacity: 0, x: at === 0 ? 0 : 40 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.35, ease: smooth }}
    >
      <p className="eqv-ask-text">
        <span className="eqv-ask-n">{heading ?? `Question ${at + 1} of ${questions.length}`}</span>
        <TexText>{text}</TexText>
      </p>
      <div className="eqv-choices">
        {choices.map((c, i) => {
          const mark = tried.includes(i) ? "wrong" : i === marking ? "right" : null;
          return (
            <MarkedButton
              key={i}
              mark={mark}
              moving={i === marking}
              disabled={mark === "wrong" && marking === null}
              onClick={() => choose(i)}
            >
              <TexText>{c.text}</TexText>
            </MarkedButton>
          );
        })}
      </div>
      <p className="eqv-ask-said" role="status" ref={said}>
        {right ? "Right!" : nudge && `Not quite. ${nudge}`}
      </p>
    </motion.div>
  );
}

type Marking = "right" | "wrong" | null;

/** A choice that turns green and bounces when it's right, or red and shakes when it's wrong. */
export function MarkedButton({
  mark,
  moving,
  className = "",
  children,
  ...rest
}: {
  mark: Marking;
  /** It has just been chosen. */
  moving: boolean;
  className?: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
  "aria-pressed"?: boolean;
}) {
  return (
    <motion.button
      {...rest}
      className={`${className} ${mark ?? ""}`.trim()}
      animate={
        !moving || !mark ? { x: 0, scale: 1 } : mark === "right" ? { scale: [1, 1.04, 1] } : { x: [0, -9, 9, -6, 6, 0] }
      }
      transition={{ duration: 0.45 }}
    >
      {children}
      {mark && <Mark right={mark === "right"} />}
    </motion.button>
  );
}

/** A tick with a small burst, or a cross, drawn as if by hand. */
function Mark({ right }: { right: boolean }) {
  const draw = { initial: { pathLength: 0 }, animate: { pathLength: 1 } };
  return (
    <svg className="eqv-mark" viewBox="0 0 24 24" aria-hidden="true">
      {right &&
        Array.from({ length: 8 }, (_, i) => {
          const [x, y] = [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)];
          return (
            <motion.circle
              key={i}
              r={1.6}
              initial={{ cx: 12 + 8 * x, cy: 12 + 8 * y, opacity: 0 }}
              animate={{ cx: 12 + 22 * x, cy: 12 + 22 * y, opacity: [0, 1, 0] }}
              transition={{ duration: 0.6, delay: 0.2 }}
            />
          );
        })}
      <motion.path d={right ? "M5 13 L10 18 L19 6" : "M6 6 L18 18"} {...draw} transition={{ duration: 0.25 }} />
      {!right && <motion.path d="M18 6 L6 18" {...draw} transition={{ duration: 0.2, delay: 0.2 }} />}
    </svg>
  );
}

/* ---------------------------------------------------------------- Avoid, Shortest path: real moves and wrong ones */

interface Offer {
  key: string;
  /** What kind of move it is, or looks like. Colors the title as the tags do in Explore. */
  tag: Tag;
  label: string;
  leads: string;
  move?: { result: MoveResult; code: MoveCode | null };
}

/** Every option looks alike and shows where it leads, so it's the maths that tells them apart. */
export function MixedOptions({
  solver,
  problem,
  onSlip,
}: {
  solver: EquationSolver;
  problem: SolvingProblem;
  onSlip: (key: string) => void;
}) {
  const { eq } = solver.current;
  const { selectedItem, options, animating } = solver;
  const id = selectedItem?.id ?? null;
  const [tried, setTried] = useState<string[]>([]);
  /** The option just chosen, while it's marked. It belongs to one equation, so going back drops it. */
  const [chosen, setChosen] = useState<{ eq: Equation; offer: Offer } | null>(null);
  const marking = chosen?.eq === eq && !animating ? chosen.offer : null;
  const settle = useEffectEvent(() => {
    if (marking?.move) solver.play(marking.move.result, marking.move.code);
    setChosen(null);
  });
  useEffect(() => {
    if (!marking) return;
    const t = window.setTimeout(() => settle(), marking.move ? CHOSEN_MS : WRONG_MS);
    return () => window.clearTimeout(t);
  }, [marking]);
  const offers = useMemo(() => {
    const real = options.map((o) => ({ o, result: o.run() }));
    const all: Offer[] = [
      ...real.map(({ o, result }) => ({
        key: o.key,
        tag: o.tag,
        label: o.label,
        leads: equationTex(result.result),
        move: { result, code: codeOf(eq, o.key, id) },
      })),
      ...trapsFor(
        problem,
        eq,
        id,
        real.map((r) => r.result.result),
      ).map((s) => ({ key: s.key, tag: s.tag, label: s.label, leads: equationTex(s.result) })),
    ];
    return shuffle(streamFor(`practice-order-${equationText(eq)}`, hashString(problem.equation)), all);
    // The options depend only on the equation and what's selected.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eq, id, problem]);
  const name = (o: Offer) => `${equationText(eq)}|${o.key}`;

  return (
    <div className={`eqv-options${animating ? " busy" : ""}`}>
      {solver.hint && <TexText className="eqv-hint">{solver.hint}</TexText>}
      <div className="eqv-options-head">
        {selectedItem ? (
          <>
            With <Tex>{sideTex([selectedItem])}</Tex> you could:
          </>
        ) : (
          `Click a term, or work on the whole ${eq.rel ? "inequality" : "equation"}:`
        )}
      </div>
      <div className="eqv-option-list">
        {offers.map((o) => (
          <MarkedButton
            key={o.key}
            className={`eqv-option eqv-offer t-${o.tag}`}
            mark={tried.includes(name(o)) ? "wrong" : marking === o ? "right" : null}
            moving={marking === o}
            disabled={animating || (tried.includes(name(o)) && marking !== o)}
            onClick={() => {
              if (marking || tried.includes(name(o))) return;
              setChosen({ eq, offer: o });
              if (o.move) return;
              setTried((t) => [...t, name(o)]);
              onSlip(o.key);
            }}
          >
            <TexText className="eqv-offer-title">{o.label}</TexText>
            <Tex className="eqv-leads">{o.leads}</Tex>
          </MarkedButton>
        ))}
        {selectedItem && (
          <button className="eqv-option ghost" onClick={solver.clearSelection}>
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Shortest path, once it's solved: the moves that got closer to the end in green, and the extra ones in yellow. Not
 * shown sooner, or students could undo until they hit on the shortest path.
 */
export function PathReview({ path }: { path: Equation[] }) {
  const steps = useMemo(() => {
    const left = path.map((eq) => shortestPath(eq, 9, 20000));
    return path.slice(1).map((eq, i) => {
      const [before, after] = [left[i], left[i + 1]];
      return { eq, closer: before !== null && after !== null && after < before };
    });
  }, [path]);
  return (
    <div className="eqv-review">
      <ol>
        {steps.map((s, i) => (
          <motion.li
            key={i}
            className={s.closer ? "right" : "extra"}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.4 + i * 0.15 }}
          >
            {i + 1}. <Tex>{equationTex(s.eq)}</Tex>
            <span className="eqv-review-note">{s.closer ? "✓" : "extra"}</span>
          </motion.li>
        ))}
      </ol>
      {steps.some((s) => !s.closer) && (
        <p className="eqv-why">Yellow moves were correct, but didn’t get you closer to the end.</p>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- Spot the mistake */

const FIRST_MS = 1600;
const STEP_MS = 2600;

interface SpotProps {
  practice: PracticeProps<SolvingProblem, SolvingResponse>;
  read: (text: string) => ParseResult;
}

export function SpotMistake(props: SpotProps) {
  return (
    <Stage>
      <MotionConfig reducedMotion="user">
        <Watch {...props} />
      </MotionConfig>
    </Stage>
  );
}

function Watch({ practice, read }: SpotProps) {
  const { problem, over } = practice;
  const { width, height } = useStageSize();
  const font = useStageFont(34, 12);
  const { start, lines } = useMemo(() => {
    const parsed = read(problem.equation);
    if (!parsed.ok) throw new Error(parsed.error);
    return { start: parsed.eq, lines: playSteps(parsed.eq, problem.steps!)! };
  }, [problem, read]);
  const wrongStep = lines.findIndex((l) => l.slip);
  const [shown, setShown] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [triedSteps, setTriedSteps] = useState<number[]>([]);
  const [triedReasons, setTriedReasons] = useState<WrongStep[]>([]);
  /** The reason just chosen, while the step and the reason are marked. */
  const [marking, setMarking] = useState<WrongStep | null>(null);
  /** The right answer has been celebrated, so the ending can show. */
  const [cheered, setCheered] = useState(false);
  const finished = shown === lines.length;
  const reason = lines[wrongStep].slip!.mistake;
  const solved = marking === reason && picked === wrongStep;
  const settle = useEffectEvent(() => {
    if (solved) {
      setCheered(true);
      practice.showResult();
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

  const explain = (said: WrongStep) => {
    if (picked === null || marking !== null || over) return;
    if (picked === wrongStep && triedReasons.includes(said)) return;
    setMarking(said);
    practice.submit(
      { moves: [], spotted: { step: picked, reason: said } },
      { hold: picked === wrongStep && said === reason },
    );
    if (picked !== wrongStep) setTriedSteps((t) => [...t, picked]);
    else if (said !== reason) setTriedReasons((t) => [...t, said]);
  };

  return (
    <div className={`eqv-root practice roomy eqv-spot${choosing ? " choosing" : ""}`} style={{ fontSize: font }}>
      {!choosing && (
        <div className="eqv-main">
          {problem.story && <p className="eqv-story">{problem.story}</p>}
          <EquationView
            frame={{ eq: shown === 0 ? start : lines[shown - 1].result }}
            baseFont={Math.min(64, width / 6.5, height / 9)}
          />
          <div className="eqv-caption">
            <TexText className={shown === 0 ? "eqv-why" : undefined}>
              {shown === 0 ? "Watch each step. One of them has a mistake." : lines[shown - 1].said}
            </TexText>
          </div>
        </div>
      )}
      <div className="eqv-spot-steps">
        <div className="eqv-spot-head">
          <span role="status">
            {ended
              ? `Step ${wrongStep + 1}: ${WRONG_STEPS[lines[wrongStep].slip!.mistake].name.toLowerCase()}.`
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
            <button onClick={() => setShown(lines.length)}>Skip to the end</button>
          )}
        </div>
        <ol>
          <li className="eqv-spot-start">
            <span>Start</span>
            <Tex>{equationTex(start)}</Tex>
          </li>
          {lines.slice(0, shown).map((l, i) => (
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
                  {i + 1}. <TexText>{l.said}</TexText>
                </span>
                <Tex>{equationTex(l.result)}</Tex>
              </MarkedButton>
            </li>
          ))}
        </ol>
      </div>
      {choosing && (
        <div className="eqv-ask">
          <p className="eqv-ask-text">What went wrong in step {picked + 1}?</p>
          <div className="eqv-choices">
            {problem.reasons!.map((r) => (
              <MarkedButton
                key={r}
                // Only the step is marked when that's what is wrong: the reason may well be the right one.
                mark={picked !== wrongStep ? null : triedReasons.includes(r) ? "wrong" : marking === r ? "right" : null}
                moving={marking === r}
                disabled={picked === wrongStep && triedReasons.includes(r) && marking === null}
                onClick={() => explain(r)}
              >
                {WRONG_STEPS[r].name}
              </MarkedButton>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
