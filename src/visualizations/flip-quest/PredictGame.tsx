import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { fmtMoney, identityK, RelationOverlay, useAnimatedK } from "../../components/numberline";
import { answerFor, makePredictItems, type Answer, type PredictKind, type Setting } from "../../core/numberline";
import type { PracticeProps } from "../../core/practice";
import type { FlipProblem, FlipResponse } from "./practice";
import { S } from "./strings";
import { Line, offEdge, Status, whyText, type Common } from "./ui";

const CHOICES: Answer[] = ["same", "flip", "equal"];

/** One question: choose first, then watch. Changing the setting asks it afresh. */
function PredictRound({
  setting,
  answer,
  common,
  onPick,
  onResult,
  resultText,
  after,
  onMoveA,
  onMoveB,
}: {
  setting: Setting;
  answer: Answer;
  common: Common;
  /** Called as soon as they choose, before anything moves. */
  onPick?: (choice: Answer) => void;
  /** Called once, when the animation has shown what happens. */
  onResult?: (correct: boolean) => void;
  /** Extra words after "Correct." or "Not this time." */
  resultText?: (correct: boolean) => string;
  /** Buttons to show once the answer is out. */
  after: (reset: () => void) => ReactNode;
  onMoveA?: (x: number) => void;
  onMoveB?: (x: number) => void;
}) {
  const { a, b, op, k } = setting;
  const sig = JSON.stringify(setting);
  const [picked, setPicked] = useState<{ sig: string; answer: Answer } | null>(null);
  const choice = picked?.sig === sig ? picked.answer : null;
  const [shownK, moving] = useAnimatedK(choice ? k : identityK(op), op);
  const settled = choice !== null && !moving;
  const correct = choice === answer;

  const reported = useRef<string | null>(null);
  useEffect(() => {
    if (!settled) {
      reported.current = null;
      return;
    }
    if (reported.current === sig) return;
    reported.current = sig;
    onResult?.(correct);
  }, [settled, sig, correct, onResult]);

  const why = settled ? whyText(common, op, k) : null;
  return (
    <>
      <RelationOverlay
        a={a}
        b={b}
        op={op}
        shownK={shownK}
        labelK={k}
        showLive={choice !== null}
        moneyView={common.money}
        inline
      />
      {common.money && <p className="fq-dim fq-legend">{S.money.legend(fmtMoney(a), fmtMoney(b))}</p>}
      <Line
        a={a}
        b={b}
        op={op}
        shownK={shownK}
        showTrails
        moneyView={common.money}
        readOnly={choice !== null}
        onMoveA={onMoveA}
        onMoveB={onMoveB}
      />
      <Status tone={!settled ? "plain" : correct ? "good" : "bad"}>
        {settled ? (
          <>
            {correct ? S.predict.right : S.predict.wrong} {S.predict.outcome[answer]} {resultText?.(correct)}
            {offEdge(op, k, a, b) && <span className="fq-why">{S.offEdge}</span>}
            {why && <span className="fq-why">{why}</span>}
          </>
        ) : (
          choice === null && S.predict.ask
        )}
      </Status>
      <div className="fq-buttons">
        {CHOICES.map((c) => (
          <button
            key={c}
            className={`fq-big${settled && c === answer ? " right" : ""}${settled && c === choice && !correct ? " wrong" : ""}${c === choice ? " chosen" : ""}`}
            disabled={choice !== null}
            aria-pressed={c === choice}
            onClick={() => {
              setPicked({ sig, answer: c });
              onPick?.(c);
            }}
          >
            {S.predict.choices[c]}
          </button>
        ))}
      </div>
      <div className="fq-buttons fq-after">{settled && after(() => setPicked(null))}</div>
    </>
  );
}

const BATCH = 40;

/** Questions until `goal` right answers in a row. A wrong answer starts the streak again. */
export function StreakGame({
  kind,
  goal,
  common,
  onWin,
}: {
  kind: PredictKind;
  goal: number;
  common: Common;
  /** Without this, the student can just keep playing. */
  onWin?: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [streak, setStreak] = useState(0);
  /** The streak before the question on screen. */
  const [before, setBefore] = useState(0);
  const [won, setWon] = useState(false);
  const batch = Math.floor(index / BATCH);
  const items = useMemo(() => makePredictItems(common.seed + batch * 10007, kind, BATCH), [common.seed, batch, kind]);
  const { answer, ...setting } = items[index % BATCH];
  const next = () => {
    // After winning, "keep going" starts a fresh streak.
    const from = won ? 0 : streak;
    setWon(false);
    setStreak(from);
    setBefore(from);
    setIndex(index + 1);
  };
  return (
    <>
      <div className="fq-streak" aria-hidden>
        {S.predict.streakLabel}
        {Array.from({ length: goal }, (_, i) => (
          <i key={i} className={i < streak ? "on" : ""} />
        ))}
      </div>
      <PredictRound
        key={index}
        setting={setting}
        answer={answer}
        common={common}
        onResult={(correct) => {
          const n = correct ? streak + 1 : 0;
          setStreak(n);
          if (n >= goal) setWon(true);
        }}
        resultText={(correct) =>
          !correct ? S.predict.reset : before + 1 >= goal ? S.predict.won(goal) : S.predict.streak(before + 1, goal)
        }
        after={() =>
          won && onWin ? (
            <button className="primary" autoFocus onClick={onWin}>
              {S.goOn}
            </button>
          ) : (
            <button className="primary" autoFocus onClick={next}>
              {won ? S.predict.keepGoing : S.next}
            </button>
          )
        }
      />
    </>
  );
}

/** A single question built from the params: how teachers and students write puzzles for each other. */
export function PuzzleGame({
  setting,
  common,
  teacher,
  onMoveA,
  onMoveB,
}: {
  setting: Setting;
  common: Common;
  teacher: boolean;
  onMoveA?: (x: number) => void;
  onMoveB?: (x: number) => void;
}) {
  const answer = answerFor(setting);
  const problem = answer === null ? S.puzzle.impossible : setting.a === setting.b ? S.puzzle.startsEqual : null;
  return (
    <>
      {teacher && <p className="fq-dim fq-teacher">{S.puzzle.teacher}</p>}
      {problem || answer === null ? (
        <>
          <RelationOverlay {...setting} shownK={setting.k} showLive={false} moneyView={common.money} inline />
          <Line a={setting.a} b={setting.b} moneyView={common.money} onMoveA={onMoveA} onMoveB={onMoveB} />
          <Status>{problem}</Status>
        </>
      ) : (
        <PredictRound
          setting={setting}
          answer={answer}
          common={common}
          onMoveA={onMoveA}
          onMoveB={onMoveB}
          after={(reset) => <button onClick={reset}>{S.again}</button>}
        />
      )}
    </>
  );
}

/** One question from a practice set. The answer is sent before the line moves, so watching can't change it. */
export function PracticeGame({
  practice,
  common,
}: {
  practice: PracticeProps<FlipProblem, FlipResponse>;
  common: Common;
}) {
  const { problem } = practice;
  return (
    <PredictRound
      setting={problem}
      answer={answerFor(problem)!}
      common={common}
      onPick={(answer) => practice.submit({ answer }, { hold: true })}
      onResult={practice.showResult}
      after={() => null}
    />
  );
}
