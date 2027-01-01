import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Board } from "./Board";
import {
  agreed,
  allWays,
  byAnswer,
  finished,
  keyOf,
  show,
  tap,
  write,
  writeLine,
  writeWork,
  type Line,
  type Way,
} from "./logic";
import { S } from "./strings";
import { Ways } from "./Ways";

type Said = { text: string; tone: "plain" | "good" | "nudge" };

/** Tap signs in any order, and collect every answer. */
export function Play({
  start,
  showCount,
  offerAgreement,
  next,
}: {
  start: Line;
  showCount: boolean;
  offerAgreement: boolean;
  /** Buttons for when every answer has been found. */
  next: ReactNode;
}) {
  const every = useMemo(() => allWays(start), [start]);
  const usual = useMemo(() => agreed(start), [start]);
  const total = byAnswer(every).length;

  /** Each line so far, the first being the puzzle. */
  const [lines, setLines] = useState<Line[]>([start]);
  const [ways, setWays] = useState<Way[]>([]);
  const [said, setSaid] = useState<Said>({ text: S.howTo, tone: "plain" });
  const [refused, setRefused] = useState<{ id: number; n: number } | null>(null);
  /** They said that's every answer, and it is. */
  const [complete, setComplete] = useState(false);
  const [agreeing, setAgreeing] = useState(false);
  /** They've opened the agreement, so its answer can stay outlined. Before that, the outline would give it away. */
  const [revealed, setRevealed] = useState(false);

  const line = lines.at(-1)!;
  const end = finished(line);
  const answers = byAnswer(ways);
  const twice = answers.find((g) => g.ways.length > 1);

  const goTo = (to: Line[]) => {
    setLines(to);
    setRefused(null);
    setSaid({ text: to.length > 1 ? S.goOn : S.howTo, tone: "plain" });
  };
  const onTap = (id: number) => {
    const t = tap(line, id);
    if (!t.ok) {
      setRefused((r) => ({ id, n: (r?.n ?? 0) + 1 }));
      return setSaid({ text: S[t.why], tone: "nudge" });
    }
    goTo([...lines, t.line]);
    const done = finished(t.line);
    if (!done) return;
    const way = { key: keyOf(done.tree), tree: done.tree, value: done.value };
    const answer = show(way.value);
    if (ways.some((w) => w.key === way.key)) return setSaid({ text: S.same(answer), tone: "plain" });
    const known = ways.some((w) => show(w.value) === answer);
    setSaid({ text: known ? S.otherWay(answer) : S.fresh(answer), tone: "good" });
    setWays([...ways, way]);
  };
  const claim = () => {
    if (answers.length === total) setComplete(true);
    else setSaid({ text: S.notAll, tone: "nudge" });
  };

  return (
    <>
      <p className="hma-question">
        {S.question}
        {showCount && <span className="hma-dim"> {S.count(total)}</span>}
      </p>

      <Board line={line} onTap={onTap} refused={refused} />
      <p className="hma-work" aria-hidden>
        {lines.length > 1 ? writeWork(lines) : "\u00a0"}
      </p>
      <p className={`hma-said ${said.tone}`} role="status">
        {said.text}
        {!end && lines.length > 1 && <span className="hma-hidden"> {S.now(writeLine(line))}</span>}
      </p>
      <div className="hma-row">
        {end ? (
          <button className="primary" autoFocus onClick={() => goTo([start])}>
            {S.again}
          </button>
        ) : (
          <button disabled={lines.length < 2} onClick={() => goTo([start])}>
            {S.restart}
          </button>
        )}
        <button disabled={lines.length < 2} onClick={() => goTo(lines.slice(0, -1))}>
          {S.undo}
        </button>
        {!complete && (
          <button disabled={ways.length === 0} onClick={claim}>
            {S.all}
          </button>
        )}
      </div>

      {complete && (
        <section className="hma-complete">
          <p className="hma-good" role="status">
            {total === 1 ? S.one : S.complete(total)}
          </p>
          {twice && total > 1 && <p>{S.luck(twice.answer)}</p>}
          <div className="hma-row">
            {offerAgreement && usual && total > 1 && !agreeing && (
              <button
                className="primary"
                onClick={() => {
                  setAgreeing(true);
                  setRevealed(true);
                }}
              >
                {S.which}
              </button>
            )}
            {next}
          </div>
          {agreeing && usual && <Agreement text={writeLine(start)} way={usual} onClose={() => setAgreeing(false)} />}
        </section>
      )}
      <Ways ways={ways} usual={revealed && usual ? usual.key : null} written={agreeing} />
    </>
  );
}

function Agreement({ text, way, onClose }: { text: string; way: Way; onClose: () => void }) {
  const A = S.agreement;
  // It opens below the fold on most screens.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, []);
  return (
    <div className="hma-agreement" ref={box}>
      <h2>{A.title}</h2>
      <p>{A.why}</p>
      <ol>
        {A.order.map((o) => (
          <li key={o}>{o}</li>
        ))}
      </ol>
      <p className="hma-here">{A.here(text, show(way.value))}</p>
      {write(way.tree) === text && <p>{A.others}</p>}
      <p className="hma-dim">{A.name}</p>
      <button onClick={onClose}>{A.close}</button>
    </div>
  );
}
