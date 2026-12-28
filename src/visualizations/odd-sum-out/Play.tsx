import { useState, type ReactNode } from "react";
import { HintButton } from "../../components/puzzles";
import { Bars } from "./Bars";
import { Board } from "./Board";
import { hintsFor } from "./hints";
import { isFull, isTimes, isTrue, LAST, type Fact, type Sums } from "./logic";
import { S } from "./strings";
import { useBoard, type BoardState } from "./useBoard";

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

/** Where the student is: what they've clicked in the group they're on, or how many groups are done. */
export function Progress({
  puzzle,
  board,
  on,
  asking = false,
}: {
  puzzle: Sums;
  board: BoardState;
  on: number | null;
  /** Nothing has been checked yet. */
  asking?: boolean;
}) {
  const { facts, gathered } = board;
  const count = facts.filter(isFull).length;
  const draft = on === null ? null : facts[on];
  return (
    <p className="os-dim">
      {on !== null && draft && draft[0] !== null && !isFull(draft)
        ? S.soFar(board.numbersIn(on), draft, isTimes(puzzle, on))
        : gathered && count < facts.length
          ? S.gathered
          : count
            ? (asking ? S.filled : S.found)(count)
            : S.start}
    </p>
  );
}

/** One group to explore. The third number clicked shows what they make, and nothing is scored. */
export function OneGroup({
  numbers,
  heading,
  children,
}: {
  numbers: number[];
  heading?: ReactNode;
  children?: ReactNode;
}) {
  const puzzle = { groups: [numbers] };
  const [said, setSaid] = useState<Fact | null>(null);
  const board = useBoard(puzzle, { exploring: true });
  const [fact] = board.facts;
  // It stays after the group opens again, until something else is clicked.
  const shown = isFull(fact) ? fact : fact[1] === null && fact[0] === said?.[0] ? said : null;
  if (isFull(fact) && fact.join() !== said?.join()) setSaid(fact);
  return (
    <>
      {heading && <div className="os-ask">{heading}</div>}
      <div className="os-board one">
        <Board puzzle={puzzle} board={board} />
        <div className="os-result" role="status">
          {shown ? (
            <Said numbers={numbers} fact={shown} />
          ) : (
            fact[0] !== null && <p className="os-dim">{S.soFar(numbers, fact, false)}</p>
          )}
        </div>
      </div>
      {children && <div className="os-side">{children}</div>}
    </>
  );
}

/** One group, with how far each number is from the one chosen. */
export function Distances({ numbers, from }: { numbers: number[]; from: number }) {
  const puzzle = { groups: [numbers] };
  const board = useBoard(puzzle);
  const [chosen, setChosen] = useState({ asked: from, from });
  if (chosen.asked !== from) setChosen({ asked: from, from });
  return (
    <div className="os-board one">
      <Board puzzle={puzzle} board={board} from={chosen.from} onFrom={(n) => setChosen({ asked: from, from: n })} />
    </div>
  );
}

/** Four groups that are already done, so their answers simplify and come together. Only the last is left. */
export function Gathering({ puzzle }: { puzzle: Sums }) {
  const board = useBoard(puzzle, { exploring: true, solved: true });
  return (
    <div className="os-board">
      <Board puzzle={puzzle} board={board} disabled="groups" />
    </div>
  );
}

/** A whole puzzle to explore. Each group says at once whether it works. */
export function Play({ puzzle, heading, children }: { puzzle: Sums; heading: ReactNode; children: ReactNode }) {
  const [latest, setLatest] = useState<number | null>(null);
  const [taken, setTaken] = useState<string[]>([]);
  const board = useBoard(puzzle, { exploring: true, onChange: setLatest });
  const { facts, phases } = board;
  const fact = latest === null ? null : facts[latest];
  const hint = hintsFor(puzzle, facts).find((h) => !taken.includes(h)) ?? null;
  const done = phases.every((p) => p === "done");
  return (
    <>
      <div className="os-ask">{heading}</div>
      <div className="os-board">
        <Board puzzle={puzzle} board={board} />
      </div>
      <div className="os-side">
        <div className="os-result" role="status">
          {latest !== null && fact && isFull(fact) ? (
            <Said numbers={board.numbersIn(latest)} fact={fact} times={isTimes(puzzle, latest)} />
          ) : (
            <Progress puzzle={puzzle} board={board} on={latest} />
          )}
          {done && <p>{S.done(board.numbersIn(LAST)[facts[LAST][0]!])}</p>}
        </div>
        <div className="os-row">
          <button
            type="button"
            disabled={facts.every((f) => f[0] === null)}
            onClick={() => {
              board.restart();
              setLatest(null);
            }}
          >
            {S.restart}
          </button>
          {!done && <HintButton hint={hint} onTake={() => setTaken([...taken, hint!])} />}
        </div>
        {children}
      </div>
    </>
  );
}
