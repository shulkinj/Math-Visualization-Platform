import { useMemo, useState, type ReactNode } from "react";
import { DotFigure, FIGURE_PAD } from "../../components/dots";
import { SpotSteps } from "../../components/practice";
import { ProofBuilder } from "../../components/proofs";
import { HintButton } from "../../components/puzzles";
import { useStageSize } from "../../components/Stage";
import { boundsOf } from "../../core/patterns";
import type { PracticeProps } from "../../core/practice";
import { emptyPlacing, firstLoose, isFull, type Placing } from "../../core/proofs";
import { isTry, lineSays } from "./argue";
import { claimOf, show, VERDICTS, verdictFrom, type Verdict } from "./claims";
import { dotProofOf, type Picture } from "./dotProofs";
import { FLAWS } from "./flaws";
import {
  flawIn,
  looseCard,
  type ArgueProblem,
  type Backing,
  type CritiqueProblem,
  type JudgeProblem,
  type OrderProblem,
  type ProofProblem,
  type ProofResponse,
} from "./practice";
import { S } from "./strings";

type Practice<P extends ProofProblem = ProofProblem> = PracticeProps<P, ProofResponse>;

/** Long steps need longer to read than the usual ones. */
const READ_MS = 4200;

/** One problem, from a practice set or the Learn page. */
export function PracticeGame({ practice }: { practice: Practice }) {
  const { problem } = practice;
  if (problem.kind === "judge") return <Judge practice={practice as Practice<JudgeProblem>} />;
  if (problem.kind === "order") return <Order practice={practice as Practice<OrderProblem>} />;
  if (problem.kind === "argue") return <Argue practice={practice as Practice<ArgueProblem>} />;
  return <Critique practice={practice as Practice<CritiqueProblem>} />;
}

/** A dot picture that fits in a box this many pixels wide and high. */
function Dots({
  picture,
  width,
  height,
  label = "",
}: {
  picture: Picture;
  width: number;
  height: number;
  label?: string;
}) {
  const { cols, rows } = boundsOf(picture.figure);
  const spacing = Math.min(26, width / (cols + 2 * FIGURE_PAD), height / (rows + 2 * FIGURE_PAD));
  return <DotFigure figure={picture.figure} bubbles={picture.bubbles} spacing={spacing} label={label} />;
}

/** Keeps the button from sending the same answer twice, and offers hints one at a time. */
function Send({
  practice,
  ready,
  label,
  hints,
  onSend,
}: {
  practice: Practice;
  ready: boolean;
  label: string;
  hints: readonly string[];
  onSend: () => void;
}) {
  const [taken, setTaken] = useState<readonly string[]>([]);
  const hint = hints.find((h) => !taken.includes(h)) ?? null;
  if (practice.over) return null;
  return (
    <div className="ays-row">
      <button type="button" className="primary" disabled={!ready} onClick={onSend}>
        {label}
      </button>
      <HintButton
        hint={hint}
        onTake={() => {
          setTaken([...taken, hint!]);
          practice.useHint();
        }}
      />
    </div>
  );
}

function Judge({ practice }: { practice: Practice<JudgeProblem> }) {
  const { problem, over } = practice;
  const claim = claimOf(problem.claim)!;
  const W = S.judge;
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [works, setWorks] = useState<number | null>(null);
  const [fails, setFails] = useState<number | null>(null);
  const [backing, setBacking] = useState<Backing | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  const response: ProofResponse | null =
    verdict === "sometimes"
      ? works === null || fails === null
        ? null
        : { verdict, works, fails }
      : verdict && backing && { verdict, backing };
  const text = JSON.stringify(response);
  const truth = verdictFrom(claim, problem.numbers);
  const spread = [problem.numbers[0], problem.numbers[Math.floor(problem.numbers.length / 2)], problem.numbers.at(-1)!];
  const rare = problem.numbers.filter((n) => claim.holds(n));
  const odd = (rare.length * 2 > problem.numbers.length ? problem.numbers.filter((n) => !claim.holds(n)) : rare)[0];
  const hints = [
    W.hintTry(`${show(spread[0])}, ${show(spread[1])} and ${show(spread[2])}`),
    truth === "sometimes" ? W.hintSome(show(odd)) : W.hintNone,
  ];
  const numbers = (label: string, value: number | null, choose: (n: number) => void) => (
    <div role="group" aria-label={label}>
      <p>{label}</p>
      <div className="ays-row">
        {problem.numbers.map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={n === value}
            aria-disabled={over}
            onClick={() => !over && choose(n)}
          >
            {show(n)}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="ays-judge">
      <p className="dim">{W.ask}</p>
      <p className="ays-claim">{claim.says}</p>
      <p className="dim">{W.about(claim.about)}</p>
      <div className="ays-row ays-verdicts" role="group" aria-label={W.ask}>
        {VERDICTS.map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={v === verdict}
            aria-disabled={over}
            onClick={() => !over && setVerdict(v)}
          >
            {W.verdicts[v]}
          </button>
        ))}
      </div>
      {verdict === "sometimes" && (
        <>
          {numbers(W.works, works, setWorks)}
          {numbers(W.fails, fails, setFails)}
        </>
      )}
      {(verdict === "always" || verdict === "never") && (
        <div role="group" aria-label={W.because}>
          <p>{W.because}</p>
          <div className="ays-choices">
            {problem.backings.map((b) => (
              <button
                key={b}
                type="button"
                aria-pressed={b === backing}
                aria-disabled={over}
                onClick={() => !over && setBacking(b)}
              >
                {W.backing(b, verdict, claim)}
              </button>
            ))}
          </div>
        </div>
      )}
      <Send
        practice={practice as Practice}
        ready={response !== null && text !== sent}
        label={W.send}
        hints={hints}
        onSend={() => {
          setSent(text);
          practice.submit(response!);
        }}
      />
      {over && (
        <div role="status">
          {response && "works" in response ? (
            <p className="pz-said right-tone">
              {claim.tells(response.works, true)} {claim.tells(response.fails, false)}
            </p>
          ) : (
            <p className="pz-said right-tone">{claim.because}</p>
          )}
        </div>
      )}
    </div>
  );
}

function Order({ practice }: { practice: Practice<OrderProblem> }) {
  const { problem, over } = practice;
  const { goal, shows, steps, draw } = dotProofOf(problem.proof)!;
  const W = S.order;
  const [placing, setPlacing] = useState<Placing>(() => emptyPlacing(steps.length));
  /** The proof that was sent, while it hasn't changed. */
  const [sent, setSent] = useState<Placing | null>(null);
  const cards = problem.cards.map((id) => ({
    says: steps.find((s) => s.id === id)!.says,
    picture: <Dots picture={draw(id, problem.numbers)} width={118} height={72} />,
  }));
  const full = isFull(placing);
  const looseAt = sent && isFull(sent) ? looseCard(problem, sent) : undefined;

  // A step that follows from what's placed so far, or the first that doesn't.
  const ids = placing.map((c) => (c === null ? null : problem.cards[c]));
  const before = ids.slice(0, ids.includes(null) ? ids.indexOf(null) : ids.length) as string[];
  const early = firstLoose(steps, before);
  const next = steps.find((s) => !before.includes(s.id) && s.needs.every((n) => before.includes(n)));
  const hints = [
    ...(before.length === 0 ? [W.hintFirst] : []),
    ...(early !== null ? [W.hintLoose(early + 1)] : next ? [W.hintNext(next.says)] : []),
  ];

  return (
    <div className="ays-order">
      <p className="ays-goal">
        <span className="dim">{W.prove}</span> {goal}.
      </p>
      <p className="dim">{W.how(shows(problem.numbers))}</p>
      <ProofBuilder
        cards={cards}
        placing={placing}
        onChange={(p) => {
          setPlacing(p);
          setSent(null);
        }}
        looseAt={looseAt}
        disabled={over}
      />
      <Send
        practice={practice as Practice}
        ready={full && sent === null}
        label={W.send}
        hints={hints}
        onSend={() => {
          if (!isFull(placing)) return;
          setSent(placing);
          practice.submit({ order: [...placing] });
        }}
      />
      {over && (
        <p className="pz-said right-tone" role="status">
          {W.done}
        </p>
      )}
    </div>
  );
}

/** Spot the mistake, with what the classmate is arguing about above it. */
function Spot<P extends ArgueProblem | CritiqueProblem>({
  practice,
  heading,
  says,
  scene,
  start,
}: {
  practice: Practice<P>;
  heading: string;
  says: readonly string[];
  scene: (shown: number, picked: number | null) => ReactNode;
  start: string;
}) {
  const { problem, over } = practice;
  const { step, reason } = useMemo(() => flawIn(problem), [problem]);
  return (
    <div className="pz-spot ays-spot">
      <SpotSteps
        over={over}
        start={start}
        steps={says.map((said) => ({ said, result: null }))}
        wrongStep={step}
        reason={reason}
        reasons={problem.reasons.map((key) => ({ key, name: FLAWS[key] }))}
        keepScene
        stepMs={READ_MS}
        onAnswer={(at, why, right) =>
          practice.submit({ spotted: { step: at, reason: why as keyof typeof FLAWS } }, { hold: right })
        }
        onCheered={practice.showResult}
        scene={(shown, picked) => (
          <>
            <p className="dim">{heading}</p>
            {scene(shown, picked)}
          </>
        )}
      />
    </div>
  );
}

function Argue({ practice }: { practice: Practice<ArgueProblem> }) {
  const { problem } = practice;
  const claim = claimOf(problem.claim)!;
  return (
    <Spot
      practice={practice}
      heading={S.spot.claim}
      start={claim.says}
      says={problem.lines.map((l) => lineSays(claim, l))}
      scene={(shown) => {
        const tried = problem.lines.slice(0, shown).filter(isTry);
        return (
          <>
            <p className="ays-claim">{claim.says}</p>
            <p className="dim">{S.judge.about(claim.about)}</p>
            <p className="ays-tried">
              {tried.map((t) => (
                <span key={t.tried}>{show(t.tried)}</span>
              ))}
            </p>
          </>
        );
      }}
    />
  );
}

function Critique({ practice }: { practice: Practice<CritiqueProblem> }) {
  const { problem } = practice;
  const { goal, steps, flaws, draw } = dotProofOf(problem.proof)!;
  const { width, height, tall } = useStageSize();
  const all = [...steps, ...flaws];
  return (
    <Spot
      practice={practice}
      heading={S.spot.proof}
      start={`${goal}.`}
      says={problem.lines.map((id) => all.find((s) => s.id === id)!.says)}
      scene={(shown, picked) => {
        // The step they're looking at: the one they chose, or else the latest.
        const at = picked ?? Math.max(0, shown - 1);
        const id = problem.lines[at];
        const picture = draw(flaws.find((f) => f.id === id)?.insteadOf ?? id, problem.numbers);
        return (
          <>
            <p className="ays-goal">{goal}.</p>
            {shown > 0 && <p className="dim">{S.spot.picture(at + 1)}</p>}
            <div className="ays-scene">
              {shown > 0 && (
                <Dots
                  picture={picture}
                  width={tall ? width - 60 : width * 0.36}
                  height={tall ? 120 : height * 0.3}
                  label={S.spot.picture(at + 1)}
                />
              )}
            </div>
          </>
        );
      }}
    />
  );
}
