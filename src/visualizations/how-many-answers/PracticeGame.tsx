import { useMemo, useState } from "react";
import type { PracticeProps } from "../../core/practice";
import { Board } from "./Board";
import { finished, keepsMeaning, read, show, tap, writeLine, writeWork, type Line } from "./logic";
import type { OrderProblem, OrderResponse } from "./practice";
import { S } from "./strings";

/** One problem from a practice set. A sign tapped too early counts as a try, and isn't worked out. */
export function PracticeGame({ practice }: { practice: PracticeProps<OrderProblem, OrderResponse> }) {
  const { text } = practice.problem;
  const start = useMemo((): Line => {
    const r = read(text);
    return r.ok ? r.line : [];
  }, [text]);
  const [taps, setTaps] = useState<number[]>([]);
  const [lines, setLines] = useState<Line[]>([start]);
  const [refused, setRefused] = useState<{ id: number; n: number } | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const line = lines.at(-1)!;
  const end = finished(line);

  const onTap = (id: number) => {
    const t = tap(line, id);
    const refuse = () => setRefused((r) => ({ id, n: (r?.n ?? 0) + 1 }));
    if (!t.ok) {
      // Not a mistake: the sign has no two numbers beside it yet.
      refuse();
      return setSaid(S[t.why]);
    }
    setSaid(null);
    const next = [...taps, id];
    if (!keepsMeaning(line, id)) {
      refuse();
      return practice.submit({ taps: next });
    }
    setRefused(null);
    setTaps(next);
    setLines([...lines, t.line]);
    if (finished(t.line)) practice.submit({ taps: next });
  };

  return (
    <>
      <p className="hma-question">{S.practice.ask}</p>
      <Board line={line} onTap={onTap} refused={refused} disabled={practice.over} />
      <p className="hma-work" aria-hidden>
        {lines.length > 1 ? writeWork(lines) : "\u00a0"}
      </p>
      <p className={`hma-said ${end ? "good" : "nudge"}`} role="status">
        {end ? S.practice.done(text, show(end.value)) : said}
        {!end && !said && lines.length > 1 && <span className="hma-hidden">{S.now(writeLine(line))}</span>}
      </p>
    </>
  );
}
