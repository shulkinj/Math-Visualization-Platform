import { MotionConfig, motion } from "motion/react";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { EquationView, type EquationSolver } from "../equation";
import { MarkedButton, RIGHT_MS, SpotSteps, WRONG_MS } from "../practice";
import { Stage, useStageSize } from "../Stage";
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
} from "../../core/solving";

/* ---------------------------------------------------------------- Explore: questions once it's solved */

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
  const { start, lines } = useMemo(() => {
    const parsed = read(problem.equation);
    if (!parsed.ok) throw new Error(parsed.error);
    return { start: parsed.eq, lines: playSteps(parsed.eq, problem.steps!)! };
  }, [problem, read]);
  const wrongStep = lines.findIndex((l) => l.slip);

  return (
    <SpotSteps
      over={over}
      start={<Tex>{equationTex(start)}</Tex>}
      steps={lines.map((l) => ({ said: <TexText>{l.said}</TexText>, result: <Tex>{equationTex(l.result)}</Tex> }))}
      wrongStep={wrongStep}
      reason={lines[wrongStep].slip!.mistake}
      reasons={problem.reasons!.map((r) => ({ key: r, name: WRONG_STEPS[r].name }))}
      onAnswer={(step, reason, right) => practice.submit({ moves: [], spotted: { step, reason } }, { hold: right })}
      onCheered={practice.showResult}
      scene={(shown) => (
        <>
          {problem.story && <p className="eqv-story">{problem.story}</p>}
          <EquationView
            frame={{ eq: shown === 0 ? start : lines[shown - 1].result }}
            baseFont={Math.min(64, width / 6.5, height / 9)}
          />
        </>
      )}
    />
  );
}
