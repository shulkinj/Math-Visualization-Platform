import { useState, type ReactNode } from "react";
import { HintButton } from "../../components/puzzles";
import { Bars } from "./Bars";
import { Group } from "./Group";
import { Groups } from "./Groups";
import { hintsFor } from "./hints";
import { EMPTY, isFull, isTimes, isTrue, LAST, lastGroup, type Draft, type Fact, type Sums } from "./logic";
import { S } from "./strings";
import { clickNumber, useFacts } from "./useFacts";

/** What three numbers come to: the bars, and whether they match. */
function Said({ numbers, fact, times = false }: { numbers: readonly number[]; fact: Fact; times?: boolean }) {
  const ok = isTrue(numbers, fact, times);
  return (
    <>
      {fact[1] !== fact[2] && <Bars key={fact.join()} numbers={numbers} fact={fact} times={times} />}
      <p className={`pz-said ${ok ? "right-tone" : "wrong-tone"}`}>
        {ok ? S.yes(numbers, fact, times) : S.no(numbers, fact, times)}
      </p>
    </>
  );
}

/** One group to explore. Clicking a third number compares the bars, and nothing is scored. */
export function OneGroup({
  numbers,
  heading,
  children,
}: {
  numbers: number[];
  heading?: ReactNode;
  children?: ReactNode;
}) {
  const [draft, setDraft] = useState<Draft>(EMPTY);
  return (
    <>
      {heading && <div className="os-ask">{heading}</div>}
      <div className="os-board one">
        <Group
          g={0}
          numbers={numbers}
          draft={draft}
          onNumber={(i) => setDraft(clickNumber(draft, i))}
          onSlot={(slot) => setDraft(draft.map((p, i) => (i === slot ? null : p)) as Draft)}
        />
        <div className="os-result" role="status">
          {isFull(draft) && <Said numbers={numbers} fact={draft} />}
        </div>
      </div>
      {children && <div className="os-side">{children}</div>}
    </>
  );
}

/** One group, with how far each number is from the one chosen. */
export function Distances({ numbers, from }: { numbers: number[]; from: number }) {
  const [chosen, setChosen] = useState({ asked: from, from });
  if (chosen.asked !== from) setChosen({ asked: from, from });
  return (
    <div className="os-board one">
      <Group
        g={0}
        numbers={numbers}
        draft={EMPTY}
        from={chosen.from}
        onNumber={(i) => setChosen({ asked: from, from: numbers[i] })}
        onSlot={() => {}}
      />
    </div>
  );
}

/** A whole puzzle to explore. Each group says at once whether it works. */
export function Play({
  puzzle,
  solved = false,
  heading,
  children,
}: {
  puzzle: Sums;
  /** The first four groups are already done, and only the last is left. */
  solved?: boolean;
  heading?: ReactNode;
  children?: ReactNode;
}) {
  const [latest, setLatest] = useState<number | null>(null);
  const [taken, setTaken] = useState<string[]>([]);
  const { facts, click, clear, restart } = useFacts(setLatest, solved ? puzzle : undefined);
  const all = [...puzzle.groups, lastGroup(puzzle, facts) as number[]];
  const marks = facts.map((f, g) =>
    isFull(f) ? (isTrue(all[g], f, isTimes(puzzle, g)) ? ("right" as const) : ("wrong" as const)) : null,
  );
  const fact = latest === null ? null : facts[latest];
  const hint = hintsFor(puzzle, facts).find((h) => !taken.includes(h)) ?? null;
  const done = marks.every((m) => m === "right");
  return (
    <>
      {heading && <div className="os-ask">{heading}</div>}
      <Groups
        puzzle={puzzle}
        facts={facts}
        marks={marks}
        onNumber={click}
        onSlot={clear}
        disabled={solved && "first four"}
      />
      {!solved && (
        <div className="os-side">
          <div className="os-result" role="status">
            {latest !== null && fact && isFull(fact) ? (
              <Said numbers={all[latest]} fact={fact} times={isTimes(puzzle, latest)} />
            ) : (
              <p className="os-dim">{facts.some(isFull) ? S.found(facts.filter(isFull).length) : S.start}</p>
            )}
            {done && <p>{S.done(all[LAST][facts[LAST][0]!])}</p>}
          </div>
          <div className="os-row">
            <button
              type="button"
              disabled={facts.every((f) => f.every((p) => p === null))}
              onClick={() => {
                restart();
                setLatest(null);
              }}
            >
              {S.restart}
            </button>
            {!done && <HintButton hint={hint} onTake={() => setTaken([...taken, hint!])} />}
          </div>
          {children}
        </div>
      )}
    </>
  );
}
