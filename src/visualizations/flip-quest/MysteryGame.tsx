import { Point } from "mafs";
import { useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Trail } from "../../components/numberline";
import { WhyButton } from "../../components/why";
import { useTween } from "../../core/animation";
import { makeMachines, PAR_PROBES, runMachine, type MachineKind, type Probe } from "../../core/numberline";
import { C } from "../../theme/colors";
import { S } from "./strings";
import { Line, Status } from "./ui";

const KINDS: MachineKind[] = ["slide", "stretch", "spin"];
/** Inputs stay in this range so every output lands on the line. */
const LIMIT = 3;
const snap = (v: number) => Math.min(LIMIT, Math.max(-LIMIT, Math.round(v * 2) / 2));
const show = (v: number) => String(v).replace("-", "−");

/** Three machines with hidden rules. `limit` caps the questions for each one. */
export function MysteryGame({
  seed,
  limit = null,
  onWin,
}: {
  seed: number;
  limit?: number | null;
  onWin?: () => void;
}) {
  const [round, setRound] = useState(0);
  const [index, setIndex] = useState(0);
  /** Goes up after a wrong answer, which swaps in a different machine. */
  const [retry, setRetry] = useState(0);
  // The rule itself stays in memory: it must never reach the page, the params or a label.
  const machine = useMemo(() => makeMachines(seed + round * 1009 + retry * 10007)[index], [seed, round, retry, index]);
  const next = () => {
    setIndex(index + 1);
    setRetry(0);
  };
  return (
    <MachineRound
      key={`${round}:${index}:${retry}`}
      count={S.mystery.count(index + 1, 3)}
      ask={(x) => runMachine(machine, x)}
      check={(kind) => kind === machine.kind}
      limit={limit}
      onRetry={() => setRetry(retry + 1)}
      after={
        index < 2 ? (
          <button className="primary" autoFocus onClick={next}>
            {S.mystery.next}
          </button>
        ) : onWin ? (
          <button className="primary" autoFocus onClick={onWin}>
            {S.goOn}
          </button>
        ) : (
          <>
            <span className="fq-good">{S.mystery.done}</span>
            <button
              onClick={() => {
                setRound(round + 1);
                setIndex(0);
                setRetry(0);
              }}
            >
              {S.mystery.newRound}
            </button>
          </>
        )
      }
    />
  );
}

function MachineRound({
  count,
  ask,
  check,
  limit,
  onRetry,
  after,
}: {
  count: string;
  ask: (x: number) => number;
  check: (kind: MachineKind) => boolean;
  limit: number | null;
  onRetry: () => void;
  after: React.ReactNode;
}) {
  const reduced = useReducedMotion();
  const [x, setX] = useState(1);
  const [probes, setProbes] = useState<Probe[]>([]);
  /** The question being answered: the dot is on its way from x to the output. */
  const [going, setGoing] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [verdict, setVerdict] = useState<{ kind: MachineKind; right: boolean } | null>(null);
  const [dot, dotTo, dotSet] = useTween(1, { duration: 1 });
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const full = limit !== null && probes.length >= limit;
  const canAsk = !going && !full && !verdict;
  const move = (v: number) => {
    if (!canAsk) return;
    setX(snap(v));
    setNote(null);
  };
  const send = () => {
    if (probes.some(([p]) => p === x)) return setNote(S.mystery.repeat);
    const y = ask(x);
    setGoing(true);
    setNote(null);
    dotSet(x);
    if (reduced) dotSet(y);
    else dotTo(y);
    timer.current = window.setTimeout(
      () => {
        setGoing(false);
        setProbes((p) => [...p, [x, y]]);
        setNote(S.mystery.answer(x, y));
      },
      reduced ? 0 : 1300,
    );
  };
  const enough = probes.length >= PAR_PROBES;

  return (
    <>
      <div className="fq-mystery-top">
        <strong>{count}</strong>
        <span className="fq-dim">{S.mystery.probes(probes.length, limit, PAR_PROBES)}</span>
      </div>
      <Line
        testPoint={
          verdict || full
            ? undefined
            : going
              ? { x: dot, color: C.TEAL, label: " " }
              : { x, onMove: canAsk ? move : undefined }
        }
      >
        {probes.map(([a, b], i) => (
          <g key={a}>
            <Trail from={a} to={b} side={i % 2 ? -1 : 1} />
            <Point x={a} y={0} color={C.YELLOW} opacity={0.4} />
            <Point x={b} y={0} color={C.TEAL} opacity={0.9} />
          </g>
        ))}
      </Line>
      <div className="fq-lab">
        <table className="fq-table">
          <tbody>
            <tr>
              <th scope="row">{S.mystery.tableIn}</th>
              {probes.map(([a]) => (
                <td key={a}>{show(a)}</td>
              ))}
              {probes.length === 0 && <td className="fq-dim">?</td>}
            </tr>
            <tr>
              <th scope="row">{S.mystery.tableOut}</th>
              {probes.map(([a, b]) => (
                <td key={a}>{show(b)}</td>
              ))}
              {probes.length === 0 && <td className="fq-dim">?</td>}
            </tr>
          </tbody>
        </table>
        {!verdict && (
          <div className="fq-buttons">
            <WhyButton
              aria-label={S.mystery.moveLeft}
              disabled={going}
              why={full ? S.mystery.noMore : x <= -LIMIT && S.range(-LIMIT, LIMIT)}
              onClick={() => move(x - 0.5)}
            >
              ←
            </WhyButton>
            <WhyButton className="primary" disabled={going} why={full && S.mystery.noMore} onClick={send}>
              {S.mystery.askButton}
            </WhyButton>
            <WhyButton
              aria-label={S.mystery.moveRight}
              disabled={going}
              why={full ? S.mystery.noMore : x >= LIMIT && S.range(-LIMIT, LIMIT)}
              onClick={() => move(x + 0.5)}
            >
              →
            </WhyButton>
          </div>
        )}
      </div>
      <Status tone={!verdict ? "plain" : verdict.right ? "good" : "bad"}>
        {verdict ? (
          verdict.right ? (
            S.mystery.right[verdict.kind]
          ) : (
            S.mystery.wrong
          )
        ) : (
          <>
            {note ?? (probes.length === 0 ? S.mystery.ask : null)}{" "}
            {probes.length > 0 && (enough ? (full ? S.mystery.noMore : S.mystery.ready) : S.mystery.needTwo)}
          </>
        )}
      </Status>
      <div className="fq-buttons" role="group" aria-label={S.mystery.classify}>
        {verdict ? (
          verdict.right ? (
            after
          ) : (
            <button className="primary" autoFocus onClick={onRetry}>
              {S.mystery.newMachine}
            </button>
          )
        ) : (
          KINDS.map((kind) => (
            <WhyButton
              key={kind}
              className="fq-big"
              disabled={going}
              why={!enough && S.mystery.needTwo}
              onClick={() => setVerdict({ kind, right: check(kind) })}
            >
              {S.mystery.kinds[kind]}
            </WhyButton>
          ))
        )}
      </div>
    </>
  );
}
