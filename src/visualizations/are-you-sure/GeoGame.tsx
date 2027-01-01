import { useState } from "react";
import { ProofBuilder } from "../../components/proofs";
import { useStageSize } from "../../components/Stage";
import { emptyPlacing, firstLoose, isFull, knownFor, type Placing } from "../../core/proofs";
import { factSays, FACTS, type FactId } from "./facts";
import { GeoFigure } from "./Figure";
import { GEO_FLAWS, type GeoFlawKind } from "./flaws";
import { asksWhy, geoProofOf, inLetters, partsIn, reasonsFor5, type GeoProof } from "./geoProofs";
import { troubleIn, type ProveProblem, type ReviewProblem } from "./practice";
import { Send, Spot, type Practice } from "./Shared";
import { S } from "./strings";

const W = S.prove;

/** The facts a proof uses, which students may take as known. */
function Known({ proof }: { proof: GeoProof }) {
  return (
    <details className="ays-known">
      <summary>{W.known}</summary>
      <ul>
        {knownFor(FACTS, proof).map((f) => (
          <li key={f.id}>{f.says}</li>
        ))}
      </ul>
    </details>
  );
}

const isDashed = ({ steps }: GeoProof) => steps.some((s) => s.id === "draw");
/** Every step and flaw, with its words. */
const wordsOf = ({ steps, flaws }: GeoProof, id: string) => [...steps, ...flaws].find((s) => s.id === id)!;

/** Put a geometry proof in order, beside its figure. */
export function Prove({ practice }: { practice: Practice<ProveProblem> }) {
  const { problem, over } = practice;
  const { cards, names } = problem;
  const proof = geoProofOf(problem.proof)!;
  const { steps, flaws, level } = proof;
  const say = (text: string) => inLetters(text, names);
  const [placing, setPlacing] = useState<Placing>(() => emptyPlacing(steps.length));
  const [because, setBecause] = useState<readonly (FactId | null)[]>(() => cards.map(() => null));
  const [looking, setLooking] = useState<number | null>(null);
  /** The proof is as it was sent. */
  const [sent, setSent] = useState(false);
  const { width, height, tall } = useStageSize();

  const asks = cards.map((id) => asksWhy(proof, id));
  const full = isFull(placing);
  const ready = full && placing.every((c) => !asks[c] || because[c] !== null);
  const answer = full ? { order: [...placing], because: placing.map((c) => (asks[c] ? because[c] : null)) } : null;
  const trouble = answer && ready ? troubleIn(problem, answer.order, answer.because) : null;

  const extra = flaws.find((f) => cards.includes(f.id));
  const extraWhy = extra && GEO_FLAWS[extra.kind as GeoFlawKind];
  const ids = placing.map((c) => (c === null ? null : cards[c]));
  const before = ids.slice(0, ids.includes(null) ? ids.indexOf(null) : ids.length) as string[];
  const loose = firstLoose(steps, before);
  const next = steps.find((s) => !before.includes(s.id) && s.needs.every((n) => before.includes(n)));
  const reasonless = before.findIndex(
    (id, i) => asksWhy(proof, id) && !steps.find((s) => s.id === id)?.uses?.some((u) => u === because[placing[i]!]),
  );
  const hints = [
    ...(before.length === 0 ? [S.order.hintFirst] : []),
    ...(extraWhy ? [W.hintExtra(extraWhy)] : []),
    ...(loose !== null && before[loose] !== extra?.id
      ? [S.order.hintLoose(loose + 1)]
      : loose === null && next
        ? [S.order.hintNext(say(next.says))]
        : loose === null && reasonless >= 0
          ? [W.hintReason(reasonless + 1, factSays(steps.find((s) => s.id === before[reasonless])!.uses![0]))]
          : []),
  ];

  return (
    <div className="ays-order ays-prove">
      <p className="ays-goal">
        <span className="dim">{S.order.prove}</span> {proof.goal}.
      </p>
      <div className="ays-prove-body">
        <div className="ays-prove-figure">
          <GeoFigure
            proof={proof}
            pose={problem}
            names={names}
            width={tall ? Math.min(width - 28, 420) : Math.min(300, width * 0.24)}
            height={tall ? 190 : Math.max(180, Math.min(260, height * 0.42))}
            lit={looking === null ? [] : partsIn(wordsOf(proof, cards[looking]).says)}
            label={W.figure}
          />
          <p className="ays-target">{say(proof.target)}</p>
        </div>
        <div className="ays-prove-notes">
          <p>
            <span className="dim">{W.told}</span> {say(proof.told)}
          </p>
          <p className="dim">
            {W.how} {extra && W.extra} {level === 5 && W.reasons} {isDashed(proof) && W.dashed}
          </p>
          {level < 5 && <Known proof={proof} />}
        </div>
        <ProofBuilder
          cards={cards.map((id, i) => {
            const { says, because: why } = wordsOf(proof, id);
            return { says: say(says), because: asks[i] ? undefined : say(why) };
          })}
          placing={placing}
          onChange={(p) => {
            setPlacing(p);
            setSent(false);
          }}
          reasons={
            level === 5
              ? {
                  bank: FACTS.filter((f) => reasonsFor5(proof).includes(f.id)),
                  asks,
                  chosen: because,
                  onChoose: (card, reason) => {
                    setBecause(because.map((b, i) => (i === card ? (reason as FactId) : b)));
                    setSent(false);
                  },
                }
              : undefined
          }
          looseAt={sent ? (trouble?.at ?? null) : undefined}
          looseSays={trouble?.what === "extra" ? W.extraSays : trouble?.what === "reason" ? W.reasonSays : undefined}
          onLook={setLooking}
          disabled={over}
        />
      </div>
      <Send
        practice={practice as Practice}
        ready={ready}
        sent={sent}
        label={S.order.send}
        hints={hints}
        onSend={() => {
          if (!answer) return;
          setSent(true);
          practice.submit(level === 5 ? answer : { order: answer.order });
        }}
      />
      {over && (
        <p className="pz-said right-tone" role="status">
          {W.done} {extra && extraWhy && W.left(say(extra.says), extraWhy)}
        </p>
      )}
    </div>
  );
}

/** Find the bad step in a classmate's geometry proof. */
export function Review({ practice }: { practice: Practice<ReviewProblem> }) {
  const { problem } = practice;
  const { lines, names } = problem;
  const proof = geoProofOf(problem.proof)!;
  const { width, height, tall } = useStageSize();
  const say = (text: string) => inLetters(text, names);
  return (
    <Spot
      practice={practice}
      heading={S.spot.proof}
      names={GEO_FLAWS}
      start={say(proof.told)}
      says={lines.map((id) => {
        const { says, because } = wordsOf(proof, id);
        return (
          <span key={id}>
            {say(says)}
            <small className="pf-because">{say(because)}</small>
          </span>
        );
      })}
      scene={(shown, picked) => {
        const at = picked ?? shown - 1;
        return (
          <>
            <p className="ays-goal">{proof.goal}.</p>
            <GeoFigure
              proof={proof}
              pose={problem}
              names={names}
              width={tall ? Math.min(width - 28, 420) : width * 0.36}
              height={tall ? 170 : Math.max(150, height * 0.36)}
              lit={at < 0 ? [] : partsIn(wordsOf(proof, lines[at]).says)}
              label={W.figure}
            />
            <p className="ays-target">{say(proof.target)}</p>
          </>
        );
      }}
    />
  );
}
