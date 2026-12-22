import { useState } from "react";
import { DotGrid } from "../../components/dots";
import {
  decodePattern,
  differenceRows,
  encodePattern,
  FIGURE_COUNT,
  findProblem,
  inferTruth,
  neverRunsOut,
  type Figure,
} from "../../core/patterns";
import { strings as S } from "./strings";
import { AnswerBox, num, Panel } from "./ui";

/** The biggest figure a puzzle can ask about, so a pattern has to last at least this long. */
export const MAX_ASK = 1000;

const EMPTY: Figure[] = Array.from({ length: FIGURE_COUNT }, () => []);
const signed = (v: number) => (v < 0 ? `−${-v}` : `+${v}`);

interface MakeProps {
  /** The pattern code to start from; anything unreadable starts blank. */
  start: string;
  ask: number;
  /** Null when the link is locked. */
  onUse: ((code: string) => void) | null;
  teacher: boolean;
}

/** Draw four figures, see how they grow, prove you can solve it, and hand it to someone else. */
export function Make({ start, ask, onUse, teacher }: MakeProps) {
  const [figures, setFigures] = useState<readonly Figure[]>(() => {
    const decoded = decodePattern(start);
    return decoded.ok ? decoded.figures : EMPTY;
  });
  /** The code of the last pattern its maker solved. Any change to the dots means solving it again. */
  const [solved, setSolved] = useState<string | null>(null);

  const setFigure = (i: number, dots: Figure) => setFigures((fs) => fs.map((f, j) => (j === i ? dots : f)));
  const counts = figures.map((f) => f.length);
  const problem = findProblem(figures);
  const truth = problem ? null : inferTruth(figures);
  const lasts = truth !== null && neverRunsOut(truth.poly, MAX_ASK);
  const [changes, changesOfChanges] = differenceRows(counts);
  const code = problem ? null : encodePattern(figures);
  const solvedKey = `${code}@${ask}`;
  const ready = lasts && solved === solvedKey;

  let verdict = S.make.verdict.none;
  if (truth) verdict = lasts ? S.make.verdict[truth.kind] : S.make.verdict.runsOut;

  return (
    <>
      <header className="vp-banner">
        <h2>{S.make.title}</h2>
        <p>{S.make.help}</p>
      </header>
      <div className="vp-grids">
        {figures.map((f, i) => (
          <div key={i} className="vp-grid">
            <span>{S.figure(i + 1)}</span>
            <DotGrid
              value={f}
              onChange={(dots) => setFigure(i, dots)}
              label={S.figure(i + 1)}
              spotLabel={S.make.spot}
            />
            <div className="vp-row">
              {i < FIGURE_COUNT - 1 && (
                <button disabled={f.length === 0} onClick={() => setFigure(i + 1, f)}>
                  {S.make.copy}
                </button>
              )}
              <button disabled={f.length === 0} onClick={() => setFigure(i, [])}>
                {S.make.clear}
              </button>
            </div>
          </div>
        ))}
      </div>

      <Panel label={S.make.counts}>
        <div role="status" className="vp-growth">
          <span className="vp-dim">{S.make.counts}</span>
          <span>{counts.join(", ")}</span>
          <span className="vp-dim">{S.make.changes}</span>
          <span>{changes.map(signed).join(", ")}</span>
          {truth?.kind === "quadratic" && (
            <>
              <span className="vp-dim">{S.make.changesOfChanges}</span>
              <span>{changesOfChanges.map(signed).join(", ")}</span>
            </>
          )}
          <span className="vp-verdict">{problem ? S.make.problem(problem) : verdict}</span>
        </div>
        {truth && lasts && (
          <>
            <p className="vp-prompt">
              {S.make.gate} {S.solve.question(num(ask))}
            </p>
            <AnswerBox
              key={solvedKey}
              figure={ask}
              truth={truth.poly}
              right={S.make.right}
              wrong={S.make.wrong}
              onRight={() => setSolved(solvedKey)}
            />
          </>
        )}
        <div className="vp-row">
          <button
            className="primary"
            disabled={!ready || !onUse}
            onClick={() => {
              if (code) onUse?.(code);
            }}
          >
            {S.make.use}
          </button>
          {!onUse && <span className="vp-dim">{S.make.locked}</span>}
        </div>
        {teacher && onUse && <p className="vp-help">{S.make.teacher}</p>}
      </Panel>
    </>
  );
}
