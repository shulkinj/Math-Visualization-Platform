import { useState } from "react";
import { HintButton } from "../../components/puzzles";
import type { PracticeProps } from "../../core/practice";
import { Groups } from "./Groups";
import { hintsFor } from "./hints";
import { GROUPS, isFull, LAST, lastGroup, rightGroups, type Fact, type Sums } from "./logic";
import type { SumsResponse } from "./practice";
import { S } from "./strings";
import { useFacts } from "./useFacts";

const NOT_SENT = Array.from({ length: GROUPS + 1 }, () => false);

/** One problem from a practice set. Nothing is marked until every group is filled in and sent. */
export function PracticeGame({ practice }: { practice: PracticeProps<Sums, SumsResponse> }) {
  const { problem: puzzle, over } = practice;
  /** The groups that have been sent and haven't changed since. */
  const [sent, setSent] = useState(NOT_SENT);
  const [taken, setTaken] = useState<string[]>([]);
  const { facts, click, clear, restart } = useFacts((g) => setSent(sent.map((s, i) => s && i !== g && i !== LAST)));

  const full = facts.every(isFull);
  const count = facts.filter(isFull).length;
  // Only what was sent is marked, so what the others are now doesn't matter.
  const right = rightGroups(puzzle, facts.map((f) => (isFull(f) ? f : [0, 0, 0])) as Fact[]);
  const marks = sent.map((s, g) => {
    if (!s) return null;
    // The last group can't be judged while the numbers in it are wrong.
    if (g === LAST && right.slice(0, GROUPS).includes(false)) return null;
    return right[g] ? "right" : "wrong";
  });
  const hint = hintsFor(puzzle, facts).find((h) => !taken.includes(h)) ?? null;

  return (
    <>
      <div className="os-ask">
        <p className="os-question">{puzzle.times ? S.askTimes : S.ask}</p>
        <p>{puzzle.times ? S.lastTimes : S.lastRule}</p>
      </div>
      <Groups puzzle={puzzle} facts={facts} marks={marks} onNumber={click} onSlot={clear} disabled={over} />
      <div className="os-side">
        {over ? (
          <p className="pz-said right-tone" role="status">
            {S.done(lastGroup(puzzle, facts)[facts[LAST][0]!]!)}
          </p>
        ) : (
          <>
            <p className="os-dim" role="status">
              {count ? S.found(count) : S.start}
            </p>
            <div className="os-row">
              <button
                type="button"
                disabled={facts.every((f) => f.every((p) => p === null))}
                onClick={() => {
                  restart();
                  setSent(NOT_SENT);
                }}
              >
                {S.restart}
              </button>
              <button
                type="button"
                className="primary"
                disabled={!full || sent.every(Boolean)}
                onClick={() => {
                  setSent(sent.map(() => true));
                  practice.submit({ facts: facts as Fact[] });
                }}
              >
                {S.send}
              </button>
            </div>
            <HintButton
              hint={hint}
              onTake={() => {
                setTaken([...taken, hint!]);
                practice.useHint();
              }}
            />
          </>
        )}
      </div>
    </>
  );
}
