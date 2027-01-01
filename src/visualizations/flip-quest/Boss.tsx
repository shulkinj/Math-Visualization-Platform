import { useState } from "react";
import { Tex } from "../../components/Tex";
import { WhyButton } from "../../components/why";
import { applyOp, BOSS, contains, holdsAt, isBossMismatch, leftSideAt, rayTex, toTex } from "../../core/numberline";
import { C } from "../../theme/colors";
import { RayGame } from "./RayGame";
import { S } from "./strings";
import { Line, Moving, Status, type Common } from "./ui";

const { problem, wrong } = BOSS;
const SYMBOLS = ["<", "\\le", ">", "\\ge"];
/** The last line of working, -2x < 8, and the step that finishes it. */
const LAST = problem.steps[1];
const BEFORE_LAST = applyOp(problem.ray, problem.steps[0].op, problem.steps[0].k)!;

/** Solve it, then find what's wrong with someone else's answer. */
export function Boss({ common, onWin }: { common: Common; onWin: () => void }) {
  const [part, setPart] = useState<"solve" | "check">("solve");
  return part === "solve" ? (
    <RayGame
      problem={problem}
      common={common}
      after={
        <button className="primary" autoFocus onClick={() => setPart("check")}>
          {S.goOn}
        </button>
      }
    />
  ) : (
    <FindTheMistake onWin={onWin} />
  );
}

function FindTheMistake({ onWin }: { onWin: () => void }) {
  // The one number where both answers agree, so there's something to look for.
  const [x, setX] = useState(wrong.end);
  const [found, setFound] = useState(false);
  const [symbol, setSymbol] = useState<string | null>(null);
  const right = rayTex(problem.answer);
  const fixed = symbol === right;

  const move = (v: number) => {
    const to = Math.min(10, Math.max(-10, Math.round(v * 2) / 2));
    setX(to);
    if (isBossMismatch(to)) setFound(true);
  };
  const says = (yes: boolean) => (yes ? S.boss.yes : S.boss.no);
  const mismatch = isBossMismatch(x);
  const left = leftSideAt(problem, x);

  if (fixed)
    return (
      <Moving target={LAST.k} op={LAST.op} fromRest>
        {(shownK, moving) => (
          <>
            <div className="fq-chain">
              <span className={moving ? "now" : "fq-dim"}>
                <Tex>{toTex(BEFORE_LAST, "-2x")}</Tex>
              </span>
              <Tex className="fq-chain-op">{"\\xrightarrow{\\;\\div \\left(-2\\right)\\;}"}</Tex>
              {!moving && (
                <span className="now">
                  <Tex>{toTex(problem.answer)}</Tex>
                </span>
              )}
            </div>
            <Line op={LAST.op} shownK={shownK} ray={BEFORE_LAST} />
            <Status tone="good">{!moving && S.boss.confirm}</Status>
            <div className="fq-buttons fq-after">
              {!moving && (
                <button className="primary" autoFocus onClick={onWin}>
                  {S.goOn}
                </button>
              )}
            </div>
          </>
        )}
      </Moving>
    );

  return (
    <>
      <p className="fq-heading">
        <Tex>{toTex(problem.ray, problem.label)}</Tex>. {S.boss.ask} <Tex>{`\\color{${C.TEAL}}{${toTex(wrong)}}`}</Tex>
      </p>
      <Line ray={wrong} testPoint={{ x, onMove: move, color: mismatch ? C.RED : C.YELLOW }} />
      <div className="fq-lab">
        <table className={`fq-table fq-verdicts${mismatch ? " mismatch" : ""}`}>
          <tbody>
            <tr>
              <th scope="row">{S.boss.student}</th>
              <td>{says(contains(wrong, x))}</td>
            </tr>
            <tr>
              <th scope="row">{S.boss.original}</th>
              <td>{says(holdsAt(problem, x))}</td>
            </tr>
          </tbody>
        </table>
        <div className="fq-buttons">
          <WhyButton aria-label={S.mystery.moveLeft} why={x <= -10 && S.range(-10, 10)} onClick={() => move(x - 1)}>
            ←
          </WhyButton>
          <WhyButton aria-label={S.mystery.moveRight} why={x >= 10 && S.range(-10, 10)} onClick={() => move(x + 1)}>
            →
          </WhyButton>
        </div>
      </div>
      <Status tone={mismatch || symbol ? "bad" : "plain"}>
        {symbol
          ? S.boss.wrongSymbol[symbol]
          : mismatch
            ? S.boss.disagree(x, left, holdsAt(problem, x))
            : found
              ? S.boss.agree(x)
              : S.boss.find}
      </Status>
      {found && (
        <div className="fq-buttons" role="group" aria-label={S.boss.fix}>
          <span>{S.boss.fix}</span>
          <Tex>x</Tex>
          {SYMBOLS.map((s) => (
            <button
              key={s}
              className={`fq-symbol${s === symbol ? " wrong" : ""}`}
              aria-label={S.boss.symbolNames[s]}
              onClick={() => setSymbol(s)}
            >
              <Tex>{s}</Tex>
            </button>
          ))}
          <Tex>-4</Tex>
        </div>
      )}
    </>
  );
}
