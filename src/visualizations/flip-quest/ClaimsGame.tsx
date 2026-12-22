import { useEffect, useState } from "react";
import { RelationOverlay } from "../../components/numberline";
import { claimById, isCounterexample, type ClaimId, type Op, type Setting } from "../../core/numberline";
import { S } from "./strings";
import { Line, Moving, offEdge, Status, whyText, type Common } from "./ui";

const OPS: Op[] = ["multiply", "divide", "add"];
/** A setting that breaks none of the claims. */
const START: Setting = { a: 1, b: 3, op: "multiply", k: 2 };
const snap = (v: number) => Math.min(4, Math.max(-4, Math.round(v * 2) / 2));
/** How long a counterexample has to sit still before it counts, so a slider can pass through one. */
const HOLD = 700;

/** Try to break each claim in turn. */
export function ClaimsGame({ ids, common, onWin }: { ids: ClaimId[]; common: Common; onWin?: () => void }) {
  const [index, setIndex] = useState(0);
  const [broken, setBroken] = useState(false);
  const last = index === ids.length - 1;
  const id = ids[index];
  const go = (i: number) => {
    setIndex(i);
    setBroken(false);
  };
  return (
    <>
      <div className={`fq-claim${broken ? " broken" : ""}`}>
        {ids.length > 1 && <span className="fq-dim">{S.claims.count(index + 1, ids.length)}</span>}
        <strong>{S.claims.text[id]}</strong>
        {broken && <span className="fq-stamp">{S.claims.broken}</span>}
      </div>
      {!broken && <p className="fq-dim fq-legend">{S.claims.ask}</p>}
      <ClaimRound
        key={`${id}:${index}`}
        id={id}
        common={common}
        onBroken={() => setBroken(true)}
        after={
          !last ? (
            <button className="primary" autoFocus onClick={() => go(index + 1)}>
              {S.claims.next}
            </button>
          ) : onWin ? (
            <button className="primary" autoFocus onClick={onWin}>
              {S.goOn}
            </button>
          ) : (
            <>
              <span className="fq-good">{S.claims.allBroken}</span>
              <button onClick={() => go(0)}>{S.claims.restart}</button>
            </>
          )
        }
      />
    </>
  );
}

function ClaimRound({
  id,
  common,
  onBroken,
  after,
}: {
  id: ClaimId;
  common: Common;
  onBroken: () => void;
  after: React.ReactNode;
}) {
  const claim = claimById(id);
  const [s, setS] = useState<Setting>(START);
  const [broken, setBroken] = useState(false);
  const found = isCounterexample(claim, s);

  useEffect(() => {
    if (!found || broken) return;
    const timer = window.setTimeout(() => {
      setBroken(true);
      onBroken();
    }, HOLD);
    return () => window.clearTimeout(timer);
    // `s` restarts the wait whenever anything changes.
  }, [found, broken, s, onBroken]);

  const set = (change: Partial<Setting>) => !broken && setS((old) => ({ ...old, ...change }));
  const why = broken ? whyText(common, s.op, s.k) : null;
  const message = broken
    ? `${S.claims.found} ${S.claims.evidence[id]}`
    : found
      ? S.claims.almost
      : s.op === "divide" && s.k === 0
        ? S.claims.divideByZero
        : claim.hypothesis(s)
          ? S.claims.holds
          : s.a === s.b
            ? S.claims.sameNumbers
            : S.claims.notAbout[id];

  return (
    <>
      {/* Once it breaks, the move is played again from the start. */}
      <Moving key={broken ? "replay" : "live"} target={s.k} op={s.op} fromRest={broken}>
        {(gliding, moving) => {
          // While exploring, follow the slider exactly.
          const shownK = broken ? gliding : s.k;
          return (
            <>
              <RelationOverlay
                {...s}
                shownK={shownK}
                labelK={s.k}
                showLive={!(s.op === "divide" && s.k === 0)}
                moneyView={common.money}
                inline
              />
              <Line
                {...s}
                shownK={shownK}
                showTrails
                moneyView={common.money}
                readOnly={broken}
                onMoveA={(x) => set({ a: snap(x) })}
                onMoveB={(x) => set({ b: snap(x) })}
              />
              <Status tone={broken && !moving ? "good" : "plain"}>
                {message}
                {!broken && offEdge(s.op, s.k, s.a, s.b) && <span className="fq-why">{S.offEdge}</span>}
                {why && <span className="fq-why">{why}</span>}
              </Status>
            </>
          );
        }}
      </Moving>
      {broken ? (
        <div className="fq-buttons fq-after">{after}</div>
      ) : (
        <div className="fq-dials">
          <div className="fq-segments" role="group" aria-label={S.claims.operation}>
            {OPS.map((op) => (
              <button key={op} aria-pressed={op === s.op} aria-label={S.ops[op]} onClick={() => set({ op })}>
                {S.opNames[op]}
              </button>
            ))}
          </div>
          <Dial name="k" value={s.k} min={-3} max={3} step={0.1} onChange={(k) => set({ k })} />
          <Dial name="a" value={s.a} min={-4} max={4} step={0.5} onChange={(a) => set({ a })} />
          <Dial name="b" value={s.b} min={-4} max={4} step={0.5} onChange={(b) => set({ b })} />
        </div>
      )}
    </>
  );
}

function Dial({
  name,
  value,
  min,
  max,
  step,
  onChange,
}: {
  name: "a" | "b" | "k";
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className={`fq-dial ${name}`}>
      <span>{name}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <output>{String(value).replace("-", "−")}</output>
    </label>
  );
}
