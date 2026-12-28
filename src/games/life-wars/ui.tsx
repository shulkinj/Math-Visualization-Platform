import { useState, type CSSProperties } from "react";
import { Badge, colorOf } from "../../components/fx";
import { paintCell } from "./look";
import type { Playback } from "./useRun";
import type { Common } from "./views";

export const plural = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : "s"}`;
export const hasTeams = (v: Pick<Common, "groups">) => v.groups.some((g) => g[1] !== undefined);

/** Remembers the choice while the page is open. */
let patternsOn = false;
export function usePatterns(): [boolean, () => void] {
  const [on, setOn] = useState(patternsOn);
  return [on, () => setOn((patternsOn = !on))];
}

/** A cell in a group's color, with its mark: the key to the board. */
export function Swatch({ group, patterns = true }: { group: number | null; patterns?: boolean }) {
  return (
    <canvas
      className="lw-swatch"
      width={36}
      height={36}
      aria-hidden="true"
      ref={(el) => {
        const g = el?.getContext("2d");
        if (!g) return;
        g.clearRect(0, 0, 36, 36);
        paintCell(g, group, patterns, 0, 0, 36);
      }}
    />
  );
}

export interface Row {
  group: number;
  name: string;
  /** For the shape of someone who plays for themselves. */
  seat: number | null;
  n: number;
  more?: number;
}

/** A row for each color, from these numbers. */
export function rowsFor(view: Common, numbers: readonly number[], more?: readonly number[]): Row[] {
  return view.groups.map(([, team], group) => {
    const seat = view.roster.findIndex((r) => r[1] === group);
    return {
      group,
      name: team ?? view.roster[seat]?.[0] ?? "",
      seat: team === undefined ? seat : null,
      n: numbers[group],
      more: more?.[group],
    };
  });
}

const ROW = 2.35;

/** The colors in order, with bars. Rows slide past each other as the order changes. */
export function Ranks({ rows, show, mine, patterns, title }: { rows: Row[]; show: number; mine?: number; patterns: boolean; title: string }) {
  const order = [...rows].sort((a, b) => b.n - a.n || a.group - b.group);
  const most = Math.max(1, order[0]?.n ?? 0);
  const at = order.findIndex((r) => r.group === mine);
  // Someone further down is always shown their own row, last.
  const seen = at >= show ? [...order.slice(0, show - 1), order[at]] : order.slice(0, show);
  const place = (r: Row) => 1 + order.filter((o) => o.n > r.n).length;
  const left = order.length - seen.length;
  return (
    <section>
      <h2>{title}</h2>
      <ol className="lw-ranks" style={{ height: `${seen.length * ROW}rem` }}>
        {rows.flatMap((r) => {
          const i = seen.indexOf(r);
          if (i < 0) return [];
          const style = { transform: `translateY(${i * ROW}rem)`, "--part": r.n / most, "--color": colorOf(r.group) } as CSSProperties;
          return [
            <li key={r.group} style={style} data-mine={r.group === mine || undefined}>
              <b>{place(r)}</b>
              {r.seat === null ? <Swatch group={r.group} patterns={patterns} /> : <Badge seat={r.seat} group={r.group} />}
              <span>{r.name}{r.group === mine && (r.seat === null ? " (your team)" : " (you)")}</span>
              {!!r.more && <em>+{r.more}</em>}
              <strong>{r.n}</strong>
            </li>,
          ];
        })}
      </ol>
      {left > 0 && <p className="hint">and {left} more</p>}
    </section>
  );
} // prettier-ignore

/** Play, step and drag through a run. */
export function Scrubber({ last, playback: { generation, playing, go, toggle } }: { last: number; playback: Playback }) {
  return (
    <div className="lw-scrub" role="group" aria-label="Look through the generations">
      <button onClick={toggle}>{playing ? "Pause" : generation >= last ? "Play again" : "Play"}</button>
      <button aria-label="Back one generation" disabled={generation <= 0} onClick={() => go(generation - 1)}>‹</button>
      <input type="range" aria-label="Generation" min={0} max={last} value={generation} onChange={(e) => go(Number(e.target.value))} />
      <button aria-label="Forward one generation" disabled={generation >= last} onClick={() => go(generation + 1)}>›</button>
      <output>{generation} of {last}</output>
    </div>
  );
} // prettier-ignore

export function Progress({ done: [n, of], what }: { done: [number, number]; what: string }) {
  return (
    <div className="lw-progress" role="status">
      <i style={{ transform: `scaleX(${of ? n / of : 0})` }} />
      <span>
        <strong>{n}</strong> of {of} {what}
      </span>
    </div>
  );
}

/** The rules in brief. */
export function Rules({ view }: { view: Common }) {
  return (
    <section className="lw-rules">
      <h1>How Life works</h1>
      <p>Every cell looks at the 8 cells around it. Then the whole board changes at once.</p>
      <ul>
        <li>
          <strong>Stay alive:</strong> a live cell with 2 or 3 live neighbors stays, and keeps its color.
        </li>
        <li>
          <strong>Fade:</strong> with fewer it's lonely, and with more it's crowded. Either way, it goes.
        </li>
        <li>
          <strong>Be born:</strong> an empty cell with exactly 3 live neighbors comes alive, in the color most of them
          share. If all 3 differ, it's wild and belongs to nobody.
        </li>
      </ul>
      <p>
        Plant up to {view.cells} cells in your zone. After {view.generations} generations, you score every cell in your
        color.
      </p>
    </section>
  );
}
