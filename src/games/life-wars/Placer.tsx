import { useEffect, useMemo, useRef, useState } from "react";
import { Badge, colorOf, play, shapeOf } from "../../components/fx";
import { MINE, packZone, runAlone, tally, unpackZone, WILD, ZONE, ZONE_CELLS } from "../../core/life";
import { LifeBoard } from "./LifeBoard";
import type { Action } from "./rules";
import { plural, Progress, Scrubber } from "./ui";
import { usePlayback } from "./useRun";
import { readPlacement, type PlayerView } from "./views";

interface Try {
  /** Packed. */
  cells: string;
  left: number;
}

/** Test runs live only on this device. Kept for the tab, so a refresh doesn't hand out more. */
const KEY = "life-wars.tests";
const tagOf = (v: PlayerView) => `${v.round} ${v.wild} ${v.seat} ${v.places.join()}`;
function savedTries(v: PlayerView): Try[] {
  try {
    const { tag, tries } = JSON.parse(sessionStorage.getItem(KEY) ?? "{}") as { tag?: string; tries?: Try[] };
    return tag === tagOf(v) && Array.isArray(tries) ? tries : [];
  } catch {
    return [];
  }
}
function saveTries(v: PlayerView, tries: Try[]) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ tag: tagOf(v), tries }));
  } catch {
    // Private browsing with storage turned off: the count just doesn't survive a refresh.
  }
}

/** Long enough that tapping several cells sends one message. */
const DRAFT_MS = 350;

/** Choose cells, test them, and lock them in. Give it a new `key` each round. */
export function Placer({ view, act, paused, calm, patterns }: { view: PlayerView; act: (a: Action) => void; paused: boolean; calm: boolean; patterns: boolean }) {
  const { round, wild: packedWild, generations, tests, locked, group, seat } = view;
  const wild = useMemo(() => unpackZone(packedWild)!, [packedWild]);
  const [cells, setCells] = useState<number[]>(() => (view.mine ? unpackZone(readPlacement(view.mine).cells)! : []));
  const [tries, setTries] = useState(() => savedTries(view));
  const [test, setTest] = useState<{ cells: string; n: number } | null>(null);
  const [full, setFull] = useState(false);
  const packed = packZone(cells);
  const off = paused || locked;
  const left = tests === null ? Infinity : tests - tries.length;
  const tried = tries.find((t) => t.cells === packed);

  // What's on the board counts if time runs out, so keep the host up to date.
  const sent = useRef(packed);
  useEffect(() => {
    if (off || sent.current === packed) return;
    const t = setTimeout(() => {
      sent.current = packed;
      act({ type: "draft", round, cells: packed });
    }, DRAFT_MS);
    return () => clearTimeout(t);
  }, [packed, off, round, act]);

  const toggle = (i: number) => {
    if (off || wild.includes(i)) return;
    const has = cells.includes(i);
    setFull(!has && cells.length >= view.cells);
    if (!has && cells.length >= view.cells) return play("wrong");
    play(has ? "tick" : "pop", cells.length);
    setCells(has ? cells.filter((c) => c !== i) : [...cells, i]);
  };
  const show = (text: string) => setTest({ cells: text, n: (test?.n ?? 0) + 1 });
  const runTest = () => {
    if (!tried) {
      const frames = runAlone(cells, wild, generations);
      const next = [...tries, { cells: packed, left: tally(frames[generations], MINE)[MINE] }];
      setTries(next);
      saveTries(view, next);
    }
    show(packed);
  };
  const canTest = cells.length > 0 && (left > 0 || !!tried) && !paused;
  const spare = view.cells - cells.length;

  return (
    <div className="lw-place" data-testing={test ? true : undefined}>
      <section className="lw-edit">
        <h2>
          <Badge seat={seat} group={group} /> Your zone
        </h2>
        <p role="status" className="lw-say" data-warn={full || undefined}>
          {locked ? "Locked in. You can change it until everyone is."
          : full ? `That's all ${view.cells}. Tap one of yours to take it back first.`
          : cells.length === 0 ? `Tap squares to plant up to ${view.cells} cells.`
          : spare > 0 ? `${plural(spare, "cell")} left to plant.`
          : "All planted. Test them, or move some around."}
        </p>
        <ZoneGrid cells={cells} wild={wild} seat={seat} group={group} off={off} toggle={toggle} />
        <div className="lw-buttons">
          {locked ? (
            <button className="lw-big" disabled={paused} onClick={() => act({ type: "unlock", round })}>Change my cells</button>
          ) : (
            <>
              <button className={`lw-big ${tried ? "" : "primary"}`} disabled={!canTest} onClick={runTest}>
                {tried ? "Watch it again" : "Test it"}
                {tests !== null && <small>{left > 0 ? `${left} of ${tests} left` : "None left"}</small>}
              </button>
              <button className={`lw-big ${tried || left <= 0 ? "primary" : ""}`} disabled={paused || !cells.length} onClick={() => act({ type: "lock", round, cells: packed })}>Lock in</button>
              <button disabled={off || !cells.length} onClick={() => (setCells([]), setFull(false))}>Clear</button>
            </>
          )}
        </div>
      </section>

      <section className="lw-test">
        {test ? (
          <TestRun key={test.n} cells={test.cells} view={view} wild={wild} calm={calm} patterns={patterns} close={() => setTest(null)} />
        ) : (
          <div className="lw-pitch">
            <h2>Try before you lock in</h2>
            <p>Most first ideas fade away. A test runs your zone by itself for {generations} generations, and nobody else sees it.</p>
            <p>The hollow gray cells are <strong>wild</strong>. They're alive, they belong to nobody, and every zone has the same ones this round.</p>
          </div>
        )}
        {tries.length > 0 && (
          <div className="lw-tries">
            <h2>Your tests</h2>
            <ul>
              {tries.map((t, i) => (
                <li key={i}>
                  <button disabled={off} aria-pressed={t.cells === packed} aria-label={`Test ${i + 1}, ${plural(t.left, "cell")} left. Use these cells`} onClick={() => { setCells(unpackZone(t.cells)!); setFull(false); show(t.cells); }}>
                    <Mini cells={unpackZone(t.cells)!} wild={wild} group={group} />
                    {t.left}
                  </button>
                </li>
              ))}
            </ul>
            <p className="hint">Cells left at the end. Tap one to use it again.</p>
          </div>
        )}
        <Progress done={view.done} what="locked in" />
        {view.mates.length > 0 && (
          <div className="lw-tries">
            <h2>Teammates who are in</h2>
            <ul>
              {view.mates.map(readPlacement).map((m) => (
                <li key={m.seat}><Mini cells={unpackZone(m.cells)!} wild={wild} group={group} />{view.roster[m.seat][0]}</li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
} // prettier-ignore

/** Squares to tap. With a keyboard, the arrow keys move around and Space plants. */
function ZoneGrid({ cells, wild, seat, group, off, toggle }: { cells: number[]; wild: number[]; seat: number; group: number; off: boolean; toggle: (i: number) => void }) {
  const [at, setAt] = useState(0);
  const grid = useRef<HTMLDivElement>(null);
  const move = (by: number) => {
    const to = at + by;
    // Left and right stay in the row, and up and down in the column.
    if (to < 0 || to >= ZONE_CELLS || (Math.abs(by) === 1 && Math.floor(to / ZONE) !== Math.floor(at / ZONE))) return;
    setAt(to);
    grid.current?.querySelectorAll<HTMLElement>("button")[to]?.focus();
  };
  const { path } = shapeOf(seat);
  return (
    <div
      ref={grid}
      className="lw-grid"
      role="group"
      aria-label="Your zone, 8 rows of 8"
      data-off={off || undefined}
      onKeyDown={(e) => {
        const by = { ArrowUp: -ZONE, ArrowDown: ZONE, ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (!by) return;
        e.preventDefault();
        move(by);
      }}
    >
      {Array.from({ length: ZONE_CELLS }, (_, i) => {
        const [mine, isWild] = [cells.includes(i), wild.includes(i)];
        const where = `Row ${Math.floor(i / ZONE) + 1}, column ${(i % ZONE) + 1}`;
        return (
          <button key={i} type="button" tabIndex={i === at ? 0 : -1} aria-label={`${where}: ${isWild ? "wild cell" : mine ? "your cell" : "empty"}`} aria-pressed={isWild ? undefined : mine} aria-disabled={off || isWild || undefined} data-is={isWild ? "wild" : mine ? "mine" : undefined} style={mine ? { background: colorOf(group) } : undefined} onFocus={() => setAt(i)} onClick={() => toggle(i)}>
            {mine && <svg viewBox="-1.6 -1.6 3.2 3.2" aria-hidden="true"><path d={path} /></svg>}
            {isWild && <i />}
          </button>
        );
      })}
    </div>
  );
} // prettier-ignore

function Mini({ cells, wild, group }: { cells: number[]; wild: number[]; group: number }) {
  return (
    <svg className="lw-mini" viewBox="0 0 8 8" aria-hidden="true">
      {cells.map((i) => <rect key={i} x={i % ZONE} y={Math.floor(i / ZONE)} width={1} height={1} fill={colorOf(group)} />)}
      {wild.map((i) => <rect key={i} x={(i % ZONE) + 0.2} y={Math.floor(i / ZONE) + 0.2} width={0.6} height={0.6} fill="none" stroke="currentColor" strokeWidth={0.3} />)}
    </svg>
  );
} // prettier-ignore

/** Room to show around the zone. Anything that gets further is counted instead. */
const AROUND = 7;

function TestRun({ cells, view, wild, calm, patterns, close }: { cells: string; view: PlayerView; wild: number[]; calm: boolean; patterns: boolean; close: () => void }) {
  const { generations, group } = view;
  const frames = useMemo(() => runAlone(unpackZone(cells)!, wild, generations), [cells, wild, generations]);
  const playback = usePlayback(generations, calm ? generations : 0, !calm);
  const { generation } = playback;
  const now = frames[generation];
  const count = tally(now, MINE)[MINE];
  const corner = (now.w - ZONE) / 2;
  const size = ZONE + 2 * AROUND;
  const from = corner - AROUND;
  let away = 0;
  now.cells.forEach((v, i) => {
    const [x, y] = [i % now.w, Math.floor(i / now.w)];
    if (v === MINE && (x < from || y < from || x >= from + size || y >= from + size)) away++;
  });
  return (
    <div className="lw-testrun">
      <header>
        <h2>{generation < generations ? "Testing…" : count === 0 ? "Nothing left" : `${plural(count, "cell")} left`}</h2>
        <button className="lw-close" onClick={close}>Back to my zone</button>
      </header>
      <LifeBoard frames={frames} generation={generation} groupOf={(v) => (v === WILD ? null : group)} alone={{ x: corner, y: corner }} look={{ x: corner + ZONE / 2, y: corner + ZONE / 2, size }} patterns={patterns} calm={calm} label={`Your zone alone, generation ${generation}: ${plural(count, "cell")}`} />
      <Scrubber last={generations} playback={playback} />
      <p className="hint">
        {plural(count, "cell")} now{away > 0 && `, ${away} of them out of the picture`}. Your neighbors aren't in this test, and they can change everything.
      </p>
    </div>
  );
} // prettier-ignore
