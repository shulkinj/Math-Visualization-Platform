import { useEffect, useRef, useState, type ReactNode } from "react";
import { parseLine, type Direction } from "../../../core/math";
import type { PlayerScreenProps } from "../../../multiplayer/game";
import type { Point } from "../board";
import { EquationBox, minus } from "../EquationBox";
import { LockInStory, type StoryLine } from "../LockInStory";
import { SlopePicker } from "../SlopePicker";
import { Radar, useReveal, WatchAgain } from "../fx";
import {
  Bases,
  Cursor,
  FleetBoard,
  Hints,
  KillLines,
  MyLines,
  MyPlan,
  Pins,
  revealTime,
  Route,
  ShieldMark,
  ToolLine,
  Vault,
  type Layers,
} from "./FleetBoard";
import type { Action, Own, PlayerView } from "./game";
import { basePoints } from "./game";
import { Claims, Coins, PublicLines, TreasureCard } from "./lists";
import {
  canEarn,
  canHide,
  energyFor,
  inReach,
  MOVE_COST,
  sameLine,
  SHIELD_COST,
  VAULTS,
  type Move,
  type PlanLine,
} from "./rules";
import { clueLine, driftOf, driftSince, effectiveLine, stormAt } from "./events";
import { clueLines } from "./intel";
import { coinsText, Equation, Flight, nameIn, outcome, place, STORM_TEXT, wayOf } from "./text";
import {
  Compare,
  CrossingTable,
  MovePanel,
  OrderPanel,
  OwnOrders,
  Slope,
  StormCard,
  testShot,
  Threats,
  WhatIf,
  type MoveDraft,
  type Plot,
  type TestShot,
} from "./tools";

type Props = PlayerScreenProps<PlayerView, Action>;
/** A planned line as the student chose it, so 4 over 6 stays 4 over 6 until it's reduced in front of them. */
type Draft = PlanLine & { typed?: string };
interface Orders {
  move?: Move;
  shield?: Direction;
}
const samePoint = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1];

export function FleetPlayer(props: Props) {
  // Notes and layers last the whole game. Everything else starts fresh each volley.
  const [pins, setPins] = useState<Point[]>([]);
  const [layers, setLayers] = useState<Layers>({ everyone: true, mine: true });
  const togglePin = (p: Point) =>
    setPins((old) => (old.some((q) => samePoint(p, q)) ? old.filter((q) => !samePoint(p, q)) : [...old, p]));
  const shared = { pins, togglePin, layers, setLayers };
  if (!props.view.mine)
    return (
      <div className="ss">
        <FleetBoard view={props.view}>
          <Bases view={props.view} />
        </FleetBoard>
        <aside className="ss-panel">
          <p className="ss-big">You're in! You'll get a base when the next volley starts.</p>
          <Coins view={props.view} />
        </aside>
      </div>
    );
  return <Volley key={props.view.round} {...props} {...shared} mine={props.view.mine} />;
}

interface VolleyProps extends Props {
  mine: Own;
  pins: Point[];
  togglePin: (p: Point) => void;
  layers: Layers;
  setLayers: (l: Layers) => void;
}

function Volley({ view, mine, me, act, paused, pins, togglePin, layers, setLayers }: VolleyProps) {
  const { round, phase } = view;
  const [vaults, setVaults] = useState(mine.vaults);
  const [refused, setRefused] = useState<Point | null>(null);
  const [plan, setPlan] = useState<Draft[]>(mine.plan);
  const [move, setMove] = useState<Move | undefined>(mine.move);
  const [shield, setShield] = useState<Direction | undefined>(mine.shield);
  // What the open planning tools are showing on the board. Null while a tool is folded away.
  const [moveDraft, setMoveDraft] = useState<MoveDraft | null>(null);
  const [test, setTest] = useState<TestShot | null>(null);
  const [plot, setPlot] = useState<Plot | null>(null);
  const [writing, setWriting] = useState(false);
  /** The lines to explain after locking in, kept as they were then: the results can arrive in the middle. */
  const [story, setStory] = useState<StoryLine[] | null>(null);
  const [aim, setAim] = useState<Direction>({ rise: 1, run: 1 });
  const [focus, setFocus] = useState<string | null>(null);
  const hiding = mine.hiding && (phase === "hide" || phase === "plan");
  const planning = phase === "plan" && !mine.hiding && !mine.done;

  // Every change goes to the teacher's copy, in case time runs out or this page is refreshed.
  const tapVault = (p: Point) => {
    if (paused) return;
    const next = vaults.some((v) => samePoint(v, p))
      ? vaults.filter((v) => !samePoint(v, p))
      : // With two down already, a third tap moves the second.
        [...vaults.slice(0, VAULTS - 1), p];
    if (!canHide(next, basePoints(view), mine.rivals ?? [], view.size)) return setRefused(p);
    setRefused(null);
    setVaults(next);
    act({ type: "hide", round, vaults: next, lock: false });
  };
  const send = (lines: Draft[], lock: boolean, extra: Orders = { move, shield }) =>
    act({
      type: "plan",
      round,
      plan: lines.map(({ kind, rise, run, eq }) => ({ kind, rise, run, ...(eq && { eq }) })),
      ...(extra.move && { move: extra.move }),
      ...(extra.shield && { shield: extra.shield }),
      lock,
    });
  const changePlan = (next: Draft[]) => {
    setPlan(next);
    send(next, false);
  };
  const changeOrders = (next: Orders) => {
    setMove(next.move);
    setShield(next.shield);
    send(plan, false, next);
  };
  const earns = (x: PlanLine) => view.bonus && canEarn(mine.log, x);
  const type = (index: number, typed: string) => {
    const { eq: _, ...line } = plan.filter(earns)[index];
    const eq = parseLine(typed);
    const next = plan.map((x) => (sameLine(x, line) ? { ...line, typed, ...(eq && { eq }) } : x));
    // Tell the teacher's copy only when the equation itself changes, not on every key.
    if (JSON.stringify(next.map((x) => x.eq)) === JSON.stringify(plan.map((x) => x.eq))) setPlan(next);
    else changePlan(next);
  };
  const lock = () => {
    send(plan, true);
    setWriting(false);
    if (plan.length) setStory(plan.map((x) => ({ ...x, earns: earns(x) })));
  };
  const cursor = useCursor(hiding && !paused, view.size, tapVault);

  const my = view.players.find((p) => p.id === me)!;
  const step = !story && (phase === "report" || phase === "reveal") ? phase : null;
  const reveal = useReveal(step, revealTime(view));
  const storm = stormAt(view.storms, round);
  /** Where their vaults will be once a planned move happens. */
  const after = mine.vaults.map((v, i): Point => (move?.vault === i ? [v[0] + move.dx, v[1] + move.dy] : v));
  const shot = planning && test ? testShot(view, after, test) : null;
  const pair = plot ? clueLines(view, me).filter((c) => c.key === plot.a || c.key === plot.b) : [];
  const route = planning ? (moveDraft && (moveDraft.dx || moveDraft.dy) ? moveDraft : move) : null;
  // The story comes first, even if everyone else is done. What the lines hit appears after it.
  if (story)
    return (
      <LockInStory
        lines={story}
        base={my.base!}
        slot={my.slot}
        size={view.size}
        unit="coin"
        note={
          storm && !driftOf(storm)
            ? `${STORM_TEXT[storm[1]].name}! This is the line you chose, not where it will land.`
            : undefined
        }
        onDone={() => setStory(null)}
      />
    );

  return (
    <div {...reveal.root}>
      <FleetBoard
        key={reveal.run}
        view={view}
        layers={layers}
        me={me}
        focus={focus}
        onPick={hiding ? tapVault : phase === "plan" || phase === "report" ? togglePin : undefined}
      >
        {layers.mine && (
          <g opacity={focus ? 0 : 1}>
            <MyLines view={view} me={me} />
          </g>
        )}
        {planning && <MyPlan view={view} me={me} plan={plan} aim={writing ? undefined : aim} />}
        {phase === "report" && (
          <g opacity={focus ? 0 : 1}>
            <KillLines view={view} me={me} />
          </g>
        )}
        {view.hints && (
          <g className={step ? "ss-late" : undefined}>
            <Hints view={view} me={me} />
          </g>
        )}
        {/* Once the game is over, everyone's vaults are part of the board. */}
        {phase !== "reveal" &&
          phase !== "over" &&
          (hiding ? vaults : mine.vaults).map((v, i) => (
            <Vault key={String(v)} at={v} drop={hiding} was={phase === "report" ? mine.was?.[i] : undefined} />
          ))}
        {planning && shield && mine.vaults.map((v) => <ShieldMark key={`shield-${String(v)}`} at={v} d={shield} />)}
        {route && <Route from={mine.vaults[route.vault]} by={[route.dx, route.dy]} />}
        {shot && <ToolLine line={shot.line} size={view.size} color="#ff9aae" />}
        {pair.map((c) => (
          <ToolLine key={c.key} line={c.line} size={view.size} color="var(--fg)" />
        ))}
        {view.allies?.flatMap((a) =>
          a.vaults.map((v) => (
            <Vault key={`${a.id}-${String(v)}`} at={v} slot={view.players.find((p) => p.id === a.id)?.slot} />
          )),
        )}
        <Pins pins={pins} />
        <Bases view={view} me={me} aim={planning ? aim : undefined} />
        {cursor && <Cursor at={cursor} />}
      </FleetBoard>
      <aside className={reveal.panel}>
        {phase === "plan" && <StormCard view={view} />}
        {phase === "plan" && <TreasureCard view={view} />}
        {hiding ? (
          <HidePanel
            back={round > 0}
            vaults={vaults}
            refused={
              refused &&
              (inReach(refused, mine.rivals ?? [])
                ? `${place(refused)} is a base. Pick another point.`
                : `No rival can hit ${place(refused)}: the line would need a rise or run past 6. Pick another point.`)
            }
            disabled={paused}
            lock={() => act({ type: "hide", round, vaults, lock: true })}
          />
        ) : planning && writing ? (
          <EquationBox
            lines={plan.filter(earns)}
            base={my.base!}
            unit="coin"
            disabled={paused}
            onType={type}
            onLock={lock}
            onBack={() => {
              setWriting(false);
              changePlan(plan.map(({ kind, rise, run }) => ({ kind, rise, run })));
            }}
          />
        ) : planning ? (
          <SlopePicker aim={aim} setAim={setAim} disabled={paused}>
            <PlanList
              view={view}
              aim={aim}
              plan={plan}
              setPlan={changePlan}
              orders={{ move, shield }}
              setOrders={changeOrders}
              vaults={mine.vaults}
              disabled={paused}
              lock={lock}
              write={plan.some(earns) ? () => setWriting(true) : undefined}
            >
              <MovePanel
                view={view}
                mine={mine}
                draft={moveDraft}
                setDraft={setMoveDraft}
                affordable={energyFor(plan.length, true, shield) <= view.energy}
                disabled={paused}
                onMove={(m) => changeOrders({ move: m, shield })}
              />
              <WhatIf view={view} mine={mine} vaults={after} shield={shield} test={test} setTest={setTest} />
              <Threats view={view} mine={mine} vaults={after} />
              <OrderPanel />
            </PlanList>
          </SlopePicker>
        ) : phase === "report" || phase === "reveal" ? (
          <>
            {phase === "report" && (
              <div className="ss-late">
                <Report view={view} mine={mine} me={me} />
              </div>
            )}
            <button
              className="primary ss-main"
              disabled={mine.done || paused}
              onClick={() => act({ type: "ready", round })}
            >
              {mine.done
                ? "Waiting for the others…"
                : phase === "reveal"
                  ? "Finish"
                  : round < view.rounds
                    ? "Ready for the next volley"
                    : "Show every vault"}
            </button>
            <WatchAgain reveal={reveal} />
            {phase === "report" && (
              <>
                <h2>Everyone's lines</h2>
                <PublicLines view={view} focus={focus} setFocus={setFocus} />
              </>
            )}
          </>
        ) : (
          <Waiting view={view} />
        )}
        {(phase === "plan" || phase === "report") && !hiding && (
          <div className={step ? "ss-late" : undefined}>
            <CrossingTable
              view={view}
              me={me}
              plot={plot}
              setPlot={setPlot}
              pin={(p) => !pins.some((q) => samePoint(p, q)) && togglePin(p)}
            />
          </div>
        )}
        {round > 0 && phase !== "reveal" && phase !== "over" && !hiding && (
          <Clues view={view} mine={mine} me={me} layers={layers} setLayers={setLayers} />
        )}
        <h2>{phase === "reveal" ? "Final coins, and where the vaults were" : "Coins"}</h2>
        <div className={step ? "ss-late" : undefined}>
          <Coins view={view} me={me} />
        </div>
      </aside>
    </div>
  );
}

function Waiting({ view }: { view: PlayerView }) {
  const left = view.players.filter((p) => p.here && p.base && !p.done).length;
  return (
    <div className="ss-big" role="status">
      <p>✓ Locked in.</p>
      <Radar crews={view.players.filter((p) => p.here && p.base)} />
      <p className="hint">Waiting for {left === 1 ? "1 player" : `${left} players`}.</p>
    </div>
  );
}

function HidePanel({
  back,
  vaults,
  refused,
  disabled,
  lock,
}: {
  back: boolean;
  vaults: Point[];
  /** Why the last tap didn't work. */
  refused: string | null;
  disabled: boolean;
  lock: () => void;
}) {
  return (
    <div className="ss-aim">
      <p className="ss-big">
        {back ? "Hide your two vaults somewhere new, then plan your lines." : "Tap the board to hide your two vaults."}
      </p>
      <p className="hint">
        Pick grid points that at least one rival's line could hit, and not a base. Tap a vault to pick it up again.
        Arrow keys and Enter work too.
      </p>
      <p className="ss-refused" role="status">
        {refused}
      </p>
      <p className="ss-words" aria-live="polite">
        {vaults.length ? vaults.map(place).join(" and ") : "Nothing hidden yet"}
      </p>
      <button className="primary ss-main" disabled={disabled || vaults.length < VAULTS} onClick={lock}>
        Hide them here
      </button>
    </div>
  );
}

function PlanList({
  view,
  aim,
  plan,
  setPlan,
  orders,
  setOrders,
  vaults,
  children,
  disabled,
  lock,
  write,
}: {
  view: PlayerView;
  aim: Direction;
  plan: Draft[];
  setPlan: (p: Draft[]) => void;
  orders: Orders;
  setOrders: (o: Orders) => void;
  vaults: Point[];
  /** The planning tools. */
  children: ReactNode;
  disabled: boolean;
  lock: () => void;
  /** Open the equation bonus, if any planned line can earn it. */
  write?: () => void;
}) {
  const { move, shield } = orders;
  const left = view.energy - energyFor(plan.length, move, shield);
  const pegs = [
    ...plan.map((x) => x.kind),
    ...(move ? Array.from({ length: MOVE_COST }, () => "move") : []),
    ...(shield ? Array.from({ length: SHIELD_COST }, () => "shield") : []),
  ];
  const add = (kind: PlanLine["kind"]) => {
    const line = { kind, ...aim };
    return {
      disabled: disabled || left < 1 || plan.some((x) => sameLine(x, line)),
      onClick: () => setPlan([...plan, line]),
    };
  };
  return (
    <>
      <div className="ss-add">
        <button className="ss-fire" {...add("fire")}>
          <FireIcon />
          Fire this line
        </button>
        <button className="ss-scan" {...add("scan")}>
          <ScanIcon />
          Scan this line
        </button>
      </div>
      <button
        className="ss-shield"
        disabled={disabled || (!shield && left < SHIELD_COST)}
        onClick={() => setOrders({ move, shield: aim })}
      >
        {shield ? "Change my shield to this slope" : "Shield my vaults with this slope"}
      </button>
      <p className="hint">
        Firing steals up to 2 coins from each vault it hits, but everyone sees the line. A scan is secret, and{" "}
        {view.sides ? "counts the rival vaults above, on and below the line" : "only says yes or no"}. A shield stops
        shots parallel to it, and bounces perpendicular ones back for 2 coins. Each costs 1 energy.
      </p>
      <p className="ss-words" aria-live="polite">
        Energy left: {left} of {view.energy}
        <span className="ss-energy" aria-hidden="true">
          {Array.from({ length: view.energy }, (_, i) => (
            <span key={i} className={pegs[i] && `ss-${pegs[i]}`} />
          ))}
        </span>
      </p>
      <ul className="ss-plan">
        {plan.map((x) => (
          <li key={`${x.kind}${x.rise},${x.run}`}>
            <span>
              {x.kind === "fire" ? "Fire" : "Scan"} rise {minus(x.rise)}, run {x.run}
            </span>
            <button
              aria-label="Take this line out"
              disabled={disabled}
              onClick={() => setPlan(plan.filter((y) => y !== x))}
            >
              ✕
            </button>
          </li>
        ))}
        {move && (
          <li>
            <span>
              Move {place(vaults[move.vault])} {wayOf([move.dx, move.dy])}
            </span>
            <button aria-label="Don't move it" disabled={disabled} onClick={() => setOrders({ shield })}>
              ✕
            </button>
          </li>
        )}
        {shield && (
          <li>
            <span>
              Shield: <Slope d={shield} />
            </span>
            <button aria-label="Take the shield down" disabled={disabled} onClick={() => setOrders({ move })}>
              ✕
            </button>
          </li>
        )}
      </ul>
      {children}
      <button className="primary ss-main" disabled={disabled} onClick={lock}>
        {pegs.length ? "Lock in" : "Skip this volley"}
      </button>
      {write && (
        <button disabled={disabled} onClick={write}>
          Write the equations first (+1 coin each)
        </button>
      )}
    </>
  );
}

const FireIcon = () => (
  <svg className="ss-icon" viewBox="-10 -10 20 20" aria-hidden="true">
    <circle r={5.5} />
    <path d="M0 -9.5V-3M0 9.5V3M-9.5 0H-3M9.5 0H3" />
  </svg>
);
const ScanIcon = () => (
  <svg className="ss-icon" viewBox="-10 -10 20 20" aria-hidden="true">
    <circle r={1.5} />
    <path d="M-4 -4A5.7 5.7 0 0 0 -4 4M4 -4A5.7 5.7 0 0 1 4 4M-7 -7A9.9 9.9 0 0 0 -7 7M7 -7A9.9 9.9 0 0 1 7 7" />
  </svg>
);

/** After a volley: who found you, then what your own lines did. */
function Report({ view, mine, me }: { view: PlayerView; mine: Own; me: string }) {
  const base = view.players.find((p) => p.id === me)!.base!;
  const mineNow = mine.log.filter((e) => e[0] === view.round);
  return (
    <>
      {mine.killcams.map((k) => {
        const safe = k.lines.every((l) => l.stopped);
        return (
          <section key={k.vault} className={safe ? "ss-hit ss-guarded" : "ss-hit"} role="status">
            <strong>
              {safe ? "Your shield saved your vault at" : "They hit your vault at"} {place(mine.vaults[k.vault])}
              {!safe && "!"}
            </strong>
            {k.lines.map((l) => (
              <div key={`${l.by},${l.rise},${l.run}`}>
                {nameIn(view, l.by)}: <Equation from={l.from} d={l} />
                <Flight view={view} volley={view.round} from={l.from} d={l} />
                {l.stopped && mine.shield && (
                  <div className="ss-right">
                    <Compare shield={mine.shield} line={effectiveLine(stormAt(view.storms, view.round), l.from, l)} />
                  </div>
                )}
              </div>
            ))}
            {!safe && (
              <div>
                You lost {coinsText(k.lost)}.{k.burned && " They burned, so nobody got them."}
              </div>
            )}
            {k.won ? <div>You won {coinsText(k.won)}.</div> : null}
            {k.burned && (
              <div className="hint">
                {place(mine.vaults[k.vault])} makes all of those equations true. It's where the lines cross.
              </div>
            )}
          </section>
        );
      })}
      <OwnOrders view={view} mine={mine} />
      <Claims view={view} />
      <h2>Your lines</h2>
      {mineNow.length ? (
        <ul className="ss-clues">
          {mineNow.map((e, i) => (
            <Clue key={i} view={view} entry={e} base={base} />
          ))}
        </ul>
      ) : (
        <p className="hint">You didn't use any this time.</p>
      )}
    </>
  );
}

function Clue({ view, entry, base }: { view: PlayerView; entry: Own["log"][number]; base: Point }) {
  const [volley, kind, rise, run] = entry;
  const drift = driftSince(view, volley);
  const now = clueLine(view, volley, base, { rise, run });
  const rehid =
    kind === "scan" &&
    entry[5] &&
    view.players.some((p) => p.base && String(p.base) !== String(base) && p.since > volley);
  return (
    <li>
      <span className="ss-status">
        {volley === view.round ? "" : `Volley ${volley}, `}
        {kind}
      </span>{" "}
      <Equation from={base} d={{ rise, run }} />
      <Flight view={view} volley={volley} from={base} d={{ rise, run }} />
      <div>{outcome(view, entry, base)}</div>
      {rehid && <div className="hint">Someone has two new hiding places since, so this count is out of date.</div>}
      {drift.some(Boolean) && (kind === "scan" ? entry[4] || entry[5] : entry[4].length) ? (
        <span className="ss-flight">
          Everything has drifted {wayOf(drift)} since, so look on <Equation from={now.from} d={now} />
        </span>
      ) : null}
      {volley === view.round && entry[1] === "fire" && entry[4].some((h) => h[2] === 1) && (
        <div className="hint">
          Burned means a rival's line crossed yours right at that vault. Where do the two lines meet?
        </div>
      )}
      {entry[1] === "fire" && entry[5] && <div className="ss-right">✓ You wrote the equation: +1 coin</div>}
    </li>
  );
}

/** Everything your own lines have told you, and what to show on the board. */
function Clues({
  view,
  mine,
  me,
  layers,
  setLayers,
}: {
  view: PlayerView;
  mine: Own;
  me: string;
  layers: Layers;
  setLayers: (l: Layers) => void;
}) {
  const base = view.players.find((p) => p.id === me)!.base!;
  const older = mine.log.filter((e) => view.phase !== "report" || e[0] < view.round).reverse();
  return (
    <>
      <h2>On the board</h2>
      <label className="row ss-check">
        <input
          type="checkbox"
          checked={layers.mine}
          onChange={(e) => setLayers({ ...layers, mine: e.target.checked })}
        />
        My lines
      </label>
      <label className="row ss-check">
        <input
          type="checkbox"
          checked={layers.everyone}
          onChange={(e) => setLayers({ ...layers, everyone: e.target.checked })}
        />
        Everyone's fired lines
      </label>
      <p className="hint">Tap a grid point to pin a note there. Only you see your pins.</p>
      {view.sides && mine.log.some((e) => e[1] === "scan") && (
        <p className="hint">The three numbers across a scanned line count the vaults on each side, and on it.</p>
      )}
      {older.length > 0 && (
        <details>
          <summary>My clues so far ({older.length})</summary>
          <ul className="ss-clues">
            {older.map((e, i) => (
              <Clue key={i} view={view} entry={e} base={base} />
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

/** Lets the arrow keys and Enter stand in for tapping the board. Null until an arrow key is used. */
function useCursor(active: boolean, size: number, pick: (p: Point) => void): Point | null {
  const [at, setAt] = useState<Point | null>(null);
  const onKey = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    onKey.current = (e) => {
      if (!active || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as HTMLElement | null)?.closest("button, a, input, select, textarea, summary")) return;
      const step = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowRight: [1, 0], ArrowLeft: [-1, 0] }[e.key];
      if (step) {
        const go = (i: number) => Math.max(-size, Math.min(size, (at?.[i] ?? 0) + (at ? step[i] : 0)));
        setAt([go(0), go(1)]);
      } else if (at && (e.key === "Enter" || e.key === " ")) pick(at);
      else return;
      e.preventDefault();
    };
  });
  useEffect(() => {
    const listen = (e: KeyboardEvent) => onKey.current(e);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);
  return active ? at : null;
}
