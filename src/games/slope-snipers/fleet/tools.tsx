/** What a student can do while planning, besides firing and scanning. Everything here runs on their own view. */
import { useState, type ReactNode } from "react";
import { Tex } from "../../../components/Tex";
import {
  add,
  eqR,
  isOnLine,
  lineTex,
  lineText,
  mul,
  rat,
  ratTex,
  relate,
  type Direction,
  type Line,
  type Rat,
} from "../../../core/math";
import { equationOf, MAX_RISE, MAX_RUN, VERTICAL, type Point } from "../board";
import { minus } from "../EquationBox";
import { Badge } from "../identity";
import { Stepper } from "../SlopePicker";
import { drifted, driftOf, effectiveLine, ORDER, stormAt, type PlacedLine } from "./events";
import { basePoints, type Own, type PlayerView } from "./game";
import { clueLines, crossing, type Found } from "./intel";
import { canMove, inReach, MOVE_COST, type Move } from "./rules";
import { place, STORM_TEXT, stormTitle, wayOf } from "./text";

/** "slope 3/2", or "vertical". */
export const Slope = ({ d }: { d: Direction }) =>
  d.run === 0 ? <>vertical</> : <>slope {<Tex>{ratTex(rat(d.rise, d.run))}</Tex>}</>;

/** The storm for this volley: what it does, and a question to think about. It doesn't work anything out. */
export function StormCard({ view }: { view: Pick<PlayerView, "storms" | "round"> }) {
  const storm = stormAt(view.storms, view.round);
  if (!storm) return null;
  const { does, think } = STORM_TEXT[storm[1]];
  const drift = driftOf(storm);
  return (
    <section className="ss-storm" role="status">
      <strong>{stormTitle(storm)}</strong>
      <p>{does}</p>
      {drift && <p>This time: {wayOf(drift)}. A vault that would leave the board or land on a ship stays put.</p>}
      <p className="hint">{think}</p>
    </section>
  );
}

/** The order things happen in, for anyone who wants to plan around it. */
export function OrderPanel() {
  return (
    <Tool title="What happens after we lock in?">
      <ol className="ss-order">
        {ORDER.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ol>
    </Tool>
  );
}

export interface MoveDraft {
  vault: number;
  dx: number;
  dy: number;
}

/** Move a vault by a vector. */
export function MovePanel({
  view,
  mine,
  draft,
  setDraft,
  affordable,
  disabled,
  onMove,
}: {
  view: PlayerView;
  mine: Own;
  draft: MoveDraft | null;
  setDraft: (d: MoveDraft | null) => void;
  affordable: boolean;
  disabled: boolean;
  onMove: (m: Move) => void;
}) {
  const range = view.moveRange;
  const m = draft ?? { vault: 0, dx: 0, dy: 0 };
  const [x, y] = mine.vaults[m.vault];
  const to: Point = [x + m.dx, y + m.dy];
  const bases = basePoints(view);
  const rivals = mine.rivals ?? [];
  const ok = canMove(mine.vaults, m, range, bases, rivals, view.size);
  const still = !m.dx && !m.dy;
  const why = still
    ? ""
    : to.some((c) => Math.abs(c) > view.size)
      ? `${place(to)} is off the board.`
      : bases.some((b) => String(b) === String(to))
        ? `${place(to)} is a base.`
        : !ok && !inReach(to, rivals)
          ? `No rival can hit ${place(to)}, so you can't hide there.`
          : !ok
            ? "Your other vault is there."
            : !affordable
              ? `That needs ${MOVE_COST} energy.`
              : "";
  return (
    <Tool title={`Move a vault (${MOVE_COST} energy)`} onToggle={(open) => setDraft(open ? m : null)}>
      <Pick
        label="Which vault"
        options={mine.vaults.map((v, i) => ({ key: i, text: place(v) }))}
        value={m.vault}
        pick={(vault) => setDraft({ ...m, vault })}
      />
      <Stepper
        label="Across"
        value={m.dx}
        off={disabled}
        min={-range}
        max={range}
        step={(by) => setDraft({ ...m, dx: m.dx + by })}
      />
      <Stepper
        label="Up"
        value={m.dy}
        off={disabled}
        min={-range}
        max={range}
        step={(by) => setDraft({ ...m, dy: m.dy + by })}
      />
      <p className="ss-words" aria-live="polite">
        {still
          ? place([x, y])
          : `(${minus(x)} ${m.dx < 0 ? "−" : "+"} ${Math.abs(m.dx)}, ${minus(y)} ${m.dy < 0 ? "−" : "+"} ${Math.abs(m.dy)}) = ${place(to)}`}
      </p>
      <p className="ss-refused" role="status">
        {why}
      </p>
      <button className="ss-move" disabled={disabled || !ok || !affordable} onClick={() => onMove(m)}>
        Plan this move
      </button>
      <p className="hint">It moves before any shot lands, so old clues about it go wrong.</p>
    </Tool>
  );
}

export interface TestShot {
  vault: number;
  rival: string;
  aim: Direction;
}

/** The line and the vault the what-if tool is comparing. Storms count only when the teacher shows previews. */
export function testShot(view: PlayerView, vaults: Point[], t: TestShot): { line: PlacedLine; at: Point } | null {
  const from = view.players.find((p) => p.id === t.rival)?.base;
  if (!from) return null;
  const storm = view.preview ? stormAt(view.storms, view.round) : null;
  return {
    line: effectiveLine(storm, from, t.aim),
    at: drifted(vaults[t.vault], driftOf(storm), view.size, basePoints(view)),
  };
}

const rivalsIn = (view: PlayerView, mine: Own) =>
  view.players.filter((p) => p.base && mine.rivals?.some((r) => String(r) === String(p.base)));

/** Stand at a rival's base and try a slope on one of your own vaults. */
export function WhatIf({
  view,
  mine,
  vaults,
  shield,
  test,
  setTest,
}: {
  view: PlayerView;
  mine: Own;
  /** Where their vaults will be, counting a planned move. */
  vaults: Point[];
  shield?: Direction;
  test: TestShot | null;
  setTest: (t: TestShot | null) => void;
}) {
  const rivals = rivalsIn(view, mine);
  const first = rivals[0];
  if (!first) return null;
  const t =
    test && rivals.some((r) => r.id === test.rival) ? test : { vault: 0, rival: first.id, aim: { rise: 1, run: 1 } };
  const set = (more: Partial<TestShot>) => setTest({ ...t, ...more });
  const shot = testShot(view, vaults, t)!;
  const hits = isOnLine(shot.line.from, shot.line, shot.at);
  const { aim } = t;
  const vertical = aim.run === 0;
  const storm = stormAt(view.storms, view.round);
  return (
    <Tool title="What if? Test a rival's shot" onToggle={(open) => setTest(open ? t : null)}>
      <Pick
        label="Your vault"
        options={vaults.map((v, i) => ({ key: i, text: place(v) }))}
        value={t.vault}
        pick={(vault) => set({ vault })}
      />
      <Pick
        label="Rival's base"
        options={rivals.map((p) => ({ key: p.id, text: p.name, icon: <Badge slot={p.slot!} /> }))}
        value={t.rival}
        pick={(rival) => set({ rival })}
      />
      <Stepper
        label="Rise"
        value={aim.rise}
        off={vertical}
        min={-MAX_RISE}
        max={MAX_RISE}
        step={(by) => set({ aim: { ...aim, rise: aim.rise + by } })}
      />
      <Stepper
        label="Run"
        value={aim.run}
        off={vertical}
        min={1}
        max={MAX_RUN}
        step={(by) => set({ aim: { ...aim, run: aim.run + by } })}
      />
      <button aria-pressed={vertical} onClick={() => set({ aim: vertical ? { rise: 1, run: 1 } : VERTICAL })}>
        Straight up and down
      </button>
      <div aria-live="polite">
        <Test line={equationOf(shot.line.from, shot.line)} p={shot.at} />
        <p>
          <strong>{hits ? "That would hit." : "That would miss."}</strong>
        </p>
        <p>
          {shield ? (
            <>
              {!hits && "If a shot with this slope did hit: "}
              <Compare shield={shield} line={shot.line} />
            </>
          ) : (
            "Pick a shield slope to see whether it would stop this shot."
          )}
        </p>
        {storm && !view.preview && (
          <p className="hint">
            This leaves out the {STORM_TEXT[storm[1]].name.toLowerCase()}. Work out what that changes yourself.
          </p>
        )}
      </div>
    </Tool>
  );
}

/** Why a shield does or doesn't stop a line. */
export function Compare({ shield, line }: { shield: Direction; line: Direction }) {
  const how = relate(shield, line);
  const upright = shield.run === 0 || line.run === 0;
  if (how === "parallel")
    return <>Your shield is parallel to it: {upright ? "both are vertical" : "same slope"}. The shot is absorbed.</>;
  if (how === "perpendicular")
    return (
      <>
        Your shield is perpendicular to it:{" "}
        {upright ? "one is flat and one is vertical" : <Tex>{`${paren(line)} \\times ${paren(shield)} = -1`}</Tex>}. The
        shot is reflected.
      </>
    );
  return (
    <>
      Your shield won't stop it: <Slope d={line} /> and <Slope d={shield} /> are neither parallel nor perpendicular.
    </>
  );
}
const paren = ({ rise, run }: Direction) =>
  rise < 0 ? `\\left(${ratTex(rat(rise, run))}\\right)` : ratTex(rat(rise, run));

/** Put a point into an equation. Says what the line really does at that x, never where to look instead. */
function Test({ line, p: [x, y] }: { line: Line; p: Point }) {
  const at: Rat | null = line.kind === "slope" ? add(mul(line.slope, rat(x)), line.intercept) : null;
  const on = line.kind === "vertical" ? eqR(line.x, rat(x)) : eqR(at!, rat(y));
  return (
    <p className={on ? "ss-right" : undefined}>
      {on ? "✓" : "✗"} <Tex>{lineTex(line)}</Tex>
      <span className="ss-sr">{lineText(line)}</span>:{" "}
      {line.kind === "vertical" ? (
        on ? (
          `x is ${minus(x)}`
        ) : (
          `x can't be ${minus(x)}`
        )
      ) : (
        <>
          when x = {minus(x)}, y = <Tex>{ratTex(at!)}</Tex>
          {!on && `, not ${minus(y)}`}
        </>
      )}
    </p>
  );
}

/** The slope from each rival's base to each vault. Only when the teacher turns it on. */
export function Threats({ view, mine, vaults }: { view: PlayerView; mine: Own; vaults: Point[] }) {
  if (!view.threats) return null;
  return (
    <Tool title="Slopes that threaten my vaults">
      <ul className="ss-clues">
        {vaults.map((v) => (
          <li key={String(v)}>
            <strong>Vault at {place(v)}</strong>
            {rivalsIn(view, mine).map((p) => {
              const d = { rise: v[1] - p.base![1], run: v[0] - p.base![0] };
              return (
                <div key={p.id}>
                  From {p.name}: <Slope d={d} />
                  {!inReach(v, [p.base!]) && " (out of reach)"}
                </div>
              );
            })}
          </li>
        ))}
      </ul>
      <p className="hint">These don't count any storm.</p>
    </Tool>
  );
}

export interface Plot {
  a: string;
  b: string;
}

/**
 * Two clues, one vault: where do the lines cross? The student works out the point first, and this checks it in both
 * equations. It never says where they do cross.
 */
export function CrossingTable({
  view,
  me,
  plot,
  setPlot,
  pin,
}: {
  view: PlayerView;
  me: string;
  plot: Plot | null;
  setPlot: (p: Plot | null) => void;
  /** Pin a point that isn't pinned yet. */
  pin: (p: Point) => void;
}) {
  const clues = clueLines(view, me);
  const [x, setX] = useState("");
  const [y, setY] = useState("");
  const [answer, setAnswer] = useState<Point | "none" | null>(null);
  if (clues.length < 2) return null;
  const a = clues.find((c) => c.key === plot?.a) ?? clues[0];
  const b = clues.find((c) => c.key === plot?.b && c !== a) ?? clues.find((c) => c !== a)!;
  const choose = (p: Plot) => {
    setPlot(p);
    setAnswer(null);
  };
  const typed = [x, y].map((s) => (/^\s*[-−]?\d{1,3}\s*$/.test(s) ? Number(s.replace("−", "-")) : null));
  const lines = [a, b].map((c) => equationOf(c.line.from, c.line));
  return (
    <Tool title="Where do two clues cross?" onToggle={(open) => setPlot(open ? { a: a.key, b: b.key } : null)}>
      <p className="hint">
        If two lines hit the same vault, the vault is on both. That point makes both equations true, so finding it is
        solving a system of equations.
      </p>
      <ClueSelect label="Line 1" clues={clues} value={a.key} other={b.key} pick={(k) => choose({ a: k, b: b.key })} />
      <ClueSelect label="Line 2" clues={clues} value={b.key} other={a.key} pick={(k) => choose({ a: a.key, b: k })} />
      <p>
        <Tex>{`\\begin{cases}${lines.map(lineTex).join(" \\\\ ")}\\end{cases}`}</Tex>
      </p>
      <form
        className="ss-xy"
        onSubmit={(e) => {
          e.preventDefault();
          if (typed[0] !== null && typed[1] !== null) setAnswer([typed[0], typed[1]]);
        }}
      >
        <Coordinate name="x" value={x} set={setX} />
        <Coordinate name="y" value={y} set={setY} />
        <button type="submit" disabled={typed.includes(null)}>
          Check
        </button>
      </form>
      <button onClick={() => setAnswer("none")}>They don't cross at a grid point</button>
      <div aria-live="polite">
        {answer === "none" ? (
          <NoCrossing a={a} b={b} />
        ) : (
          answer && <Solved lines={lines} p={answer} size={view.size} pin={() => pin(answer)} />
        )}
      </div>
    </Tool>
  );
}

function Solved({ lines, p, size, pin }: { lines: Line[]; p: Point; size: number; pin: () => void }) {
  const works = lines.filter((l) =>
    l.kind === "vertical" ? eqR(l.x, rat(p[0])) : eqR(add(mul(l.slope, rat(p[0])), l.intercept), rat(p[1])),
  ).length;
  const inside = p.every((c) => Math.abs(c) <= size);
  return (
    <>
      {lines.map((l, i) => (
        <Test key={i} line={l} p={p} />
      ))}
      <p>
        <strong>
          {works === 2
            ? `${place(p)} is on both lines, so it solves the system.`
            : works === 1
              ? "On one line but not the other. Try another point."
              : "Not on either line yet."}
        </strong>
      </p>
      {works === 2 &&
        (inside ? (
          <>
            <button onClick={pin}>Pin {place(p)}</button>
            <p className="hint">If both lines hit the same vault, it's here. They might have hit two different ones.</p>
          </>
        ) : (
          <p>That's off the board, so these lines hit two different vaults.</p>
        ))}
    </>
  );
}

function NoCrossing({ a, b }: { a: Found; b: Found }) {
  if (relate(a.line, b.line) === "parallel")
    return (
      <p className="ss-right">
        ✓ Right: they have the same slope but different intercepts, so they never cross. They hit two different vaults.
      </p>
    );
  if (crossing(a.line, b.line))
    return <p>✗ They do cross at a grid point. Set the two equations equal and try again.</p>;
  return (
    <p className="ss-right">
      ✓ Right: they cross between grid points. Vaults only hide on grid points, so these lines hit two different ones.
    </p>
  );
}

function ClueSelect({
  label,
  clues,
  value,
  other,
  pick,
}: {
  label: string;
  clues: Found[];
  value: string;
  other: string;
  pick: (key: string) => void;
}) {
  return (
    <label className="ss-write">
      <span>{label}</span>
      <select value={value} onChange={(e) => pick(e.target.value)}>
        {clues.map((c) => (
          <option key={c.key} value={c.key} disabled={c.key === other}>
            {lineText(equationOf(c.line.from, c.line)).replaceAll("-", "−")} ({c.what})
          </option>
        ))}
      </select>
    </label>
  );
}

const Coordinate = ({ name, value, set }: { name: string; value: string; set: (s: string) => void }) => (
  <label>
    {name} =
    <input
      type="text"
      value={value}
      maxLength={4}
      autoComplete="off"
      aria-label={`${name} of the crossing point`}
      onChange={(e) => set(e.target.value)}
    />
  </label>
);

/** A tool that stays folded away until it's wanted. */
function Tool({
  title,
  onToggle,
  children,
}: {
  title: string;
  onToggle?: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <details className="ss-tool" onToggle={(e) => onToggle?.(e.currentTarget.open)}>
      <summary>{title}</summary>
      <div>{children}</div>
    </details>
  );
}

function Pick<K extends string | number>({
  label,
  options,
  value,
  pick,
}: {
  label: string;
  options: { key: K; text: string; icon?: ReactNode }[];
  value: K;
  pick: (k: K) => void;
}) {
  return (
    <div className="ss-pick" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.key} aria-pressed={o.key === value} onClick={() => pick(o.key)}>
          {o.icon}
          {o.text}
        </button>
      ))}
    </div>
  );
}

/** What this volley did to a student's own vaults, besides hits. */
export function OwnOrders({ view, mine }: { view: PlayerView; mine: Own }) {
  const storm = stormAt(view.storms, view.round);
  if (!mine.was && !mine.shield) return null;
  return (
    <ul className="ss-clues">
      {mine.was?.map((from, i) => {
        const to = mine.vaults[i];
        if (String(from) === String(to)) return null;
        const why = [mine.move?.vault === i && "you moved it", driftOf(storm) && "the drift"].filter(Boolean);
        return (
          <li key={i}>
            Your vault went from {place(from)} to {place(to)} ({why.join(", then ")}).
          </li>
        );
      })}
      {mine.shield && (
        <li>
          Your shield: <Slope d={mine.shield} />
          {!mine.killcams.some((k) => k.lines.some((l) => l.stopped)) && ". It didn't stop anything this time"}
        </li>
      )}
    </ul>
  );
}
