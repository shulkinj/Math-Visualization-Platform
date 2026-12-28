import { useEffect, useRef, useState, type ReactNode } from "react";
import { isOnLine, relate } from "../../core/math";
import { C, MANIM } from "../../theme/colors";
import { MAX_RISE, MAX_RUN, type Point } from "./board";
import { Chest } from "./Chest";
import { ORDER, type Storm } from "./fleet/events";
import { STORM_TEXT } from "./fleet/text";
import { SHIELD } from "./fx";
import type { AnyHostView } from "./index";
import { lookOf, Marker } from "./identity";
import { Stepper } from "./SlopePicker";

interface Slide {
  title: string;
  text: ReactNode;
  scene: ReactNode;
}

export interface Extras {
  sides: boolean;
  treasure: boolean;
}

/** Classic has neither. */
export const extrasOf = (view: AnyHostView): Extras => ({
  sides: view.ruleset === "fleet" && view.sides,
  treasure: view.ruleset === "fleet" && view.chestCount > 0,
});

interface Props {
  ruleset: "classic" | "fleet";
  /** Is the equation bonus on? */
  bonus: boolean;
  /** The storms that can come up in this game. */
  storms: Storm[];
  /** Fleet: do scans count both sides, and does treasure float on the board? */
  extras: Extras;
  /** The button on the last page, or null on the projector, where the teacher moves the class on. */
  finish: string | null;
  /** The button that leaves early. */
  skip?: string;
  onDone?: () => void;
}

/** The captain's briefing: how to play, told as a sea battle. Nobody gets hurt, and no ship ever sinks. */
export function Tutorial({ ruleset, bonus, storms, extras, finish, skip = "Skip the briefing", onDone }: Props) {
  const [at, setAt] = useState(0);
  const slides = slidesFor(ruleset, bonus, storms, extras);
  const { title, text, scene } = slides[at];
  const last = at === slides.length - 1;
  return (
    <section className="ss-tutorial" aria-label="How to play">
      <div className="ss-scene" key={at}>
        {scene}
      </div>
      <div className="ss-brief">
        <p className="hint">
          Captain's briefing, {at + 1} of {slides.length}
        </p>
        <h1>{title}</h1>
        <div aria-live="polite">{text}</div>
        <div className="ss-add">
          <button disabled={at === 0} onClick={() => setAt(at - 1)}>
            Back
          </button>
          {last ? (
            finish && (
              <button className="primary" onClick={onDone}>
                {finish}
              </button>
            )
          ) : (
            <button className="primary" onClick={() => setAt(at + 1)}>
              Next
            </button>
          )}
        </div>
        {finish && !last && (
          <button className="ss-skip" onClick={onDone}>
            {skip}
          </button>
        )}
      </div>
    </section>
  );
}

const RETRY_MS = 2000;

/** During the briefing step, before the first turn. */
export function PlayerBriefing({
  ruleset,
  bonus,
  storms,
  extras,
  waitingFor,
  ready,
  paused,
  onReady,
}: Pick<Props, "ruleset" | "bonus" | "storms" | "extras"> & {
  waitingFor: number;
  /** The teacher's copy knows they're ready. */
  ready: boolean;
  paused: boolean;
  onReady: () => void;
}) {
  const [again, setAgain] = useState(false);
  const [finished, setFinished] = useState(false);
  // A message sent while the game is paused, or while the teacher's page reloads, is lost. Keep telling them until
  // they know, or the class would wait forever for someone who already finished.
  const tell = useRef(onReady);
  useEffect(() => {
    tell.current = onReady;
  });
  useEffect(() => {
    if (!finished || ready || paused) return;
    tell.current();
    const again = setInterval(() => tell.current(), RETRY_MS);
    return () => clearInterval(again);
  }, [finished, ready, paused]);
  if ((ready || finished) && !again)
    return (
      <div className="ss-tutorial ss-waiting">
        <Bay>
          <Ship at={[0, 0]} slot={0} big />
        </Bay>
        <div className="ss-brief" role="status">
          <h1>All hands on deck!</h1>
          <p>
            {waitingFor > 0
              ? `Waiting for ${waitingFor === 1 ? "1 more captain" : `${waitingFor} more captains`}.`
              : "The battle is about to begin."}
          </p>
          <button onClick={() => setAgain(true)}>See the briefing again</button>
        </div>
      </div>
    );
  return (
    <Tutorial
      ruleset={ruleset}
      bonus={bonus}
      storms={storms}
      extras={extras}
      finish="Set sail!"
      onDone={() => {
        setAgain(false);
        setFinished(true);
      }}
    />
  );
}

/** The projector during the briefing. */
export function HostBriefing({
  ruleset,
  bonus,
  storms,
  extras,
  ready,
  total,
  onSkip,
}: Pick<Props, "ruleset" | "bonus" | "storms" | "extras"> & { ready: number; total: number; onSkip?: () => void }) {
  return (
    <div className="ss-hostbrief">
      <Tutorial ruleset={ruleset} bonus={bonus} storms={storms} extras={extras} finish={null} />
      <p className="ss-words">
        {ready} of {total} captains ready. The battle starts when everyone is, or when you skip the briefing.
      </p>
      {onSkip && (
        <button className="primary" onClick={onSkip}>
          Skip the briefing for everyone
        </button>
      )}
    </div>
  );
}

/** A "How to play" button that opens the briefing over a running game. */
export function HowToPlay({
  ruleset,
  bonus,
  storms,
  extras,
  open,
  setOpen,
}: Pick<Props, "ruleset" | "bonus" | "storms" | "extras"> & { open: boolean; setOpen: (o: boolean) => void }) {
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open, setOpen]);
  return (
    <>
      <button className="ss-help" onClick={() => setOpen(true)}>
        How to play
      </button>
      {open && (
        <div className="ss-overlay" role="dialog" aria-modal="true" aria-label="How to play">
          <Tutorial
            ruleset={ruleset}
            bonus={bonus}
            storms={storms}
            extras={extras}
            finish="Back to the battle"
            skip="Back to the battle"
            onDone={() => setOpen(false)}
          />
        </div>
      )}
    </>
  );
}

function slidesFor(ruleset: Props["ruleset"], bonus: boolean, storms: Storm[], { sides, treasure }: Extras): Slide[] {
  const fleet = ruleset === "fleet";
  const unit = fleet ? "coin" : "point";
  const welcome: Slide = {
    title: "Welcome aboard, Captain!",
    text: (
      <p>
        The Battle of Grid Bay is about to begin. Your ship is anchored at one point on the grid. That's your base
        {fleet && ", and it stays put for the whole game"}.
      </p>
    ),
    scene: (
      <Bay>
        <Ship at={[-3, -2]} slot={0} />
        <Ship at={[3, 3]} slot={1} />
        <Ship at={[2, -4]} slot={2} />
      </Bay>
    ),
  };
  const aim: Slide = {
    title: "Aim your light beam",
    text: (
      <p>
        Your ship shines a beam both ways along a straight line. Steer it with <strong>rise</strong> (up or down) and{" "}
        <strong>run</strong> (to the right). Try it: hit the {fleet ? "treasure chest" : "target"}!
      </p>
    ),
    scene: <Practice fleet={fleet} />,
  };
  const code: Slide = {
    title: "Crack the code",
    text: (
      <p>
        Every beam has a secret code: its equation. Before you lock in, you can choose to write it yourself. Get it
        right for 1 extra {unit}. A wrong answer costs nothing.
      </p>
    ),
    scene: (
      <Bay>
        <Beam from={[-2, -3]} toward={[2, 3]} slot={0} />
        <Ship at={[-2, -3]} slot={0} />
        <circle className="ss-late" cx={0} cy={0} r={0.3} fill={C.YELLOW} />
        <text className="ss-late" x={0.7} y={2.6} fontSize={1} fill="var(--fg)">
          y = ?
        </text>
      </Bay>
    ),
  };
  const middle: Slide[] = fleet
    ? [
        {
          title: "Hide your treasure",
          text: (
            <p>
              Hide two treasure chests, your <strong>vaults</strong>, on the grid. Only you can see them. Find the other
              captains' chests before they find yours.
            </p>
          ),
          scene: (
            <Bay>
              <Ship at={[-3, -2]} slot={0} />
              <Treasure at={[1, 3]} />
              <Treasure at={[4, -3]} />
            </Bay>
          ),
        },
        aim,
        {
          title: "Fire or scan?",
          text: (
            <>
              <p>
                <strong>Fire</strong> to take up to 2 coins from every chest on your line. Everyone sees the beam, and a
                peg at its end: red with the number of hits, or white for a miss.
              </p>
              <p>
                <strong>Scan</strong> to ask in secret{" "}
                {sides
                  ? "how many chests are above, on and below your line. Even a miss tells you where to look."
                  : "whether any chest is on the line. You only hear yes or no."}
              </p>
              <p>Each one uses 1 energy.</p>
            </>
          ),
          scene: (
            <Bay>
              <Beam from={[-3, -2]} toward={[1, 2]} slot={0} />
              <Beam from={[-3, -2]} toward={[3, -4]} slot={0} dashed />
              <Ship at={[-3, -2]} slot={0} />
              <Treasure at={[1, 2]} slot={1} />
              <g className="ss-late" transform="translate(4 -5)">
                <circle r={0.6} fill={MANIM.RED_E} stroke="var(--bg)" strokeWidth={0.08} />
                <text fontSize={0.85} fill="var(--fg)" textAnchor="middle" dominantBaseline="central">
                  1
                </text>
              </g>
            </Bay>
          ),
        },
        ...(sides
          ? [
              {
                title: "Which side?",
                text: (
                  <p>
                    This scan was on y = x + 1. Two chests are above the line, where y &gt; x + 1. One is below it,
                    where y &lt; x + 1. Scan another line and compare: which part of the board is left?
                  </p>
                ),
                scene: <SidesScene />,
              },
            ]
          : []),
        ...(treasure
          ? [
              {
                title: "Treasure ahoy!",
                text: (
                  <p>
                    Wooden chests float where everyone can see them, with their coins written on the front. Fire through
                    one to take it. If two rival captains hit the same chest, it sinks and nobody gets it. Scans don't
                    pick up treasure.
                  </p>
                ),
                scene: (
                  <Bay>
                    <Beam from={[-3, -2]} toward={[1, 2]} slot={0} />
                    <Treasure at={[1, 2]} value={3} />
                    <Treasure at={[4, -3]} value={1} />
                    <Ship at={[-3, -2]} slot={0} />
                  </Bay>
                ),
              },
            ]
          : []),
        {
          title: "Two beams, no loot",
          text: (
            <p>
              If two captains hit the same chest at once, its coins are lost and nobody gets them. But now they both
              know something: the chest is where the two lines cross.
            </p>
          ),
          scene: <TwoBeams mark={<Treasure at={[1, 2]} slot={3} />} />,
        },
        {
          title: "One point, two equations",
          text: (
            <p>
              Here's what those captains know. The chest is on both lines, so its x and y must work in{" "}
              <strong>both</strong> equations. That's called solving a system of equations. Try it: which point works?
            </p>
          ),
          scene: <Solve />,
        },
        {
          title: "Raise a shield",
          text: (
            <>
              <p>
                For 1 energy, give your shield a slope. A shot <strong>parallel</strong> to it is absorbed. A shot{" "}
                <strong>perpendicular</strong> to it bounces back, and the shooter pays you 2 coins. Any other shot gets
                through.
              </p>
              <p>Try it: stop this beam both ways.</p>
            </>
          ),
          scene: <ShieldPractice />,
        },
        {
          title: "Move a chest",
          text: (
            <p>
              For 2 energy, slide one chest across and up or down. This one goes right 2 and down 3, so (1, 3) becomes
              (3, 0). It moves before the shots land, and the line that found it won't find it again.
            </p>
          ),
          scene: (
            <Bay>
              <Beam from={[-3, -1]} toward={[1, 3]} slot={1} dashed />
              <Ship at={[-3, -1]} slot={1} />
              <path d="M1 -3H3V-0.7" fill="none" stroke={C.YELLOW} strokeWidth={0.12} strokeDasharray="0.25 0.2" />
              <g className="ss-late">
                <Treasure at={[3, 0]} />
              </g>
              <g opacity={0.35}>
                <Treasure at={[1, 3]} />
              </g>
            </Bay>
          ),
        },
        ...(storms.length
          ? [
              {
                title: "Storm warning!",
                text: (
                  <>
                    <p>Some volleys have a storm. You'll always hear about it before you plan.</p>
                    <ul>
                      {storms.map((k) => (
                        <li key={k}>
                          <strong>{STORM_TEXT[k].name}:</strong> {STORM_TEXT[k].does}
                        </li>
                      ))}
                    </ul>
                    <p>Choose your line with the storm in mind. The replay shows what it did.</p>
                  </>
                ),
                scene: <StormScene storm={storms[0]} />,
              },
            ]
          : []),
      ]
    : [
        aim,
        {
          title: "Claim the targets",
          text: (
            <p>
              A target only you hit is yours: 1 point, or 2 for a gold star. If someone else's beam hits it too, it's
              gone and nobody scores it. Hit 3 or more by yourself for 2 bonus points.
            </p>
          ),
          scene: <TwoBeams mark={<Buoy at={[1, 2]} />} />,
        },
      ];
  const end: Slide = {
    title: "No ship ever sinks",
    text: (
      <p>
        {fleet
          ? "Out of coins? You're back next volley with 4 coins and two new hiding places. "
          : "Every captain plays every round, all the way to the end. "}
        Take your time, too. Being fast earns nothing; aiming well does.
      </p>
    ),
    scene: (
      <Bay>
        <Ship at={[0, 0]} slot={0} big />
      </Bay>
    ),
  };
  const order: Slide = {
    title: "How a volley plays out",
    text: (
      <>
        <p>Once everyone has locked in, this happens in order:</p>
        <ol className="ss-order">
          {ORDER.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ol>
      </>
    ),
    scene: <TwoBeams mark={<Treasure at={[1, 2]} slot={3} />} />,
  };
  return [welcome, ...middle, ...(bonus ? [code] : []), ...(fleet ? [order] : []), end];
}

// ---------- Pictures ----------
// One unit is one grid square. The y-axis points up, so scenes use ordinary coordinates.

const up = ([x, y]: Point): [number, number] => [x, -y];

/** A small patch of sea. */
function Bay({ children }: { children: ReactNode }) {
  const lines = Array.from({ length: 11 }, (_, i) => i - 5);
  return (
    <svg className="ss-bay" viewBox="-6 -6 12 12" aria-hidden="true">
      <rect x={-6} y={-6} width={12} height={12} fill="#1c1838" />
      <g stroke={MANIM.BLUE_E} strokeWidth={0.04}>
        {lines.map((n) => (
          <g key={n} strokeWidth={n === 0 ? 0.09 : undefined}>
            <line x1={n} y1={-6} x2={n} y2={6} />
            <line x1={-6} y1={n} x2={6} y2={n} />
          </g>
        ))}
      </g>
      {children}
    </svg>
  );
}

function Ship({ at, slot, big = false }: { at: Point; slot: number; big?: boolean }) {
  const [x, y] = up(at);
  return (
    <g transform={`translate(${x} ${y}) scale(${big ? 2.6 : 1})`}>
      <g className="ss-bob">
        <g fill="#a29dc0" stroke="var(--bg)" strokeWidth={0.05}>
          <path d="M0.55 0L1.35 -0.32M-0.55 0L-1.35 -0.32" stroke="#d9d3ee" strokeWidth={0.12} />
          <path d="M-0.95 0.2V-0.1H-0.5V0.2zM0.95 0.2V-0.1H0.5V0.2z" />
          <path d="M-0.42 0.2V-0.35H0.42V0.2z" fill="#c3bde0" />
          <path d="M-1.5 0.18H1.6L1.15 0.8H-1.15z" />
          <path d="M-1.27 0.5H1.37L1.15 0.8H-1.15z" fill="#a8405a" />
        </g>
        <g transform="translate(0 -0.75)">
          <Marker slot={slot} r={0.42} />
        </g>
      </g>
    </g>
  );
}

function Beam({ from, toward, slot, dashed = false }: { from: Point; toward: Point; slot: number; dashed?: boolean }) {
  const [x, y] = up(from);
  const [tx, ty] = up(toward);
  const k = 20 / Math.hypot(tx - x, ty - y);
  return (
    <g className={dashed ? "ss-late" : "ss-shot"}>
      {[k, -k].map((s) => (
        <line
          key={s}
          x1={x}
          y1={y}
          x2={x + s * (tx - x)}
          y2={y + s * (ty - y)}
          pathLength={dashed ? undefined : 1}
          strokeDasharray={dashed ? "0.3 0.3" : undefined}
          stroke={lookOf(slot).color}
          strokeWidth={0.16}
        />
      ))}
    </g>
  );
}

const Treasure = ({ at, slot, value }: { at: Point; slot?: number; value?: number }) => {
  const [x, y] = up(at);
  return (
    <g transform={`translate(${x} ${y}) scale(0.62)`}>
      <Chest slot={slot} value={value} />
    </g>
  );
};

const Buoy = ({ at, hit = false }: { at: Point; hit?: boolean }) => {
  const [x, y] = up(at);
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={0.5} fill="var(--bg)" stroke={hit ? C.YELLOW : "var(--fg)"} strokeWidth={0.12} />
      <circle r={0.18} fill={hit ? C.YELLOW : "var(--fg)"} />
    </g>
  );
};

/** Two ships whose lines cross at (1, 2). */
const TwoBeams = ({ mark }: { mark: ReactNode }) => (
  <Bay>
    <Beam from={[-3, -2]} toward={[1, 2]} slot={0} />
    <Beam from={[4, -4]} toward={[1, 2]} slot={1} />
    {mark}
    <path className="ss-late" d="M0.3 -2.7L1.7 -1.3M1.7 -2.7L0.3 -1.3" stroke={C.RED} strokeWidth={0.18} />
    <Ship at={[-3, -2]} slot={0} />
    <Ship at={[4, -4]} slot={1} />
  </Bay>
);

/** A chance to steer the beam before it counts. */
function Practice({ fleet }: { fleet: boolean }) {
  const [rise, setRise] = useState(1);
  const [run, setRun] = useState(1);
  const ship: Point = [-3, -2];
  const mark: Point = [3, 1];
  const hit = isOnLine(ship, { rise, run }, mark);
  const [x, y] = up(ship);
  const step = (n: number, by: number, min: number, max: number) => Math.max(min, Math.min(max, n + by));
  return (
    <>
      <Bay>
        <g stroke={lookOf(0).color} strokeWidth={0.16}>
          {[4, -4].map((k) => (
            <line key={k} x1={x} y1={y} x2={x + k * run} y2={y - k * rise} />
          ))}
        </g>
        <polyline
          points={`${x},${y} ${x + run},${y} ${x + run},${y - rise}`}
          fill="none"
          stroke={C.YELLOW}
          strokeWidth={0.12}
          strokeDasharray="0.25 0.2"
        />
        {fleet ? <Treasure at={mark} slot={1} /> : <Buoy at={mark} hit={hit} />}
        {hit && <circle className="ss-pulse" cx={mark[0]} cy={-mark[1]} r={1} fill="none" strokeWidth={0.14} />}
        <Ship at={ship} slot={0} />
      </Bay>
      <div className="ss-practice">
        <Stepper
          label="Rise"
          value={rise}
          off={false}
          step={(by) => setRise(step(rise, by, -MAX_RISE, MAX_RISE))}
          min={-MAX_RISE}
          max={MAX_RISE}
        />
        <Stepper
          label="Run"
          value={run}
          off={false}
          step={(by) => setRun(step(run, by, 1, MAX_RUN))}
          min={1}
          max={MAX_RUN}
        />
        <p className="ss-words" role="status">
          {hit ? "Direct hit! Great aim, Captain." : "Not yet. Turn the beam."}
        </p>
      </div>
    </>
  );
}

/** Find the point that makes both equations true: y = x + 1 and y = −2x + 4 cross at (1, 2). */
function Solve() {
  const [x, setX] = useState(-1);
  const [y, setY] = useState(0);
  const checks = [
    { text: "y = x + 1", at: x + 1 },
    { text: "y = −2x + 4", at: -2 * x + 4 },
  ];
  const solved = checks.every((c) => c.at === y);
  return (
    <>
      <Bay>
        <Beam from={[-3, -2]} toward={[1, 2]} slot={0} />
        <Beam from={[4, -4]} toward={[1, 2]} slot={1} />
        {solved && <Treasure at={[1, 2]} slot={3} />}
        <circle cx={x} cy={-y} r={0.32} fill="none" stroke={C.YELLOW} strokeWidth={0.16} />
        <Ship at={[-3, -2]} slot={0} />
        <Ship at={[4, -4]} slot={1} />
      </Bay>
      <div className="ss-practice">
        <Stepper label="x" value={x} off={false} step={(by) => setX(x + by)} min={-5} max={5} />
        <Stepper label="y" value={y} off={false} step={(by) => setY(y + by)} min={-5} max={5} />
        <div className="ss-words" role="status">
          {checks.map((c) => (
            <div key={c.text} className={c.at === y ? "ss-right" : undefined}>
              {c.at === y ? "✓" : "✗"} {c.text}
            </div>
          ))}
          {solved ? "Found it! (1, 2) works in both." : "It has to work in both."}
        </div>
      </div>
    </>
  );
}

/** Turn a shield until it stops a beam of slope 2, by being parallel or perpendicular. */
function ShieldPractice() {
  const [rise, setRise] = useState(1);
  const [run, setRun] = useState(1);
  const how = relate({ rise, run }, { rise: 2, run: 1 });
  const chest: Point = [1, 2];
  const k = 1.5 / Math.hypot(rise, run);
  return (
    <>
      <Bay>
        <Beam from={[-1, -2]} toward={chest} slot={1} />
        <Ship at={[-1, -2]} slot={1} />
        <Treasure at={chest} />
        <line
          x1={1 - k * run}
          y1={-2 + k * rise}
          x2={1 + k * run}
          y2={-2 - k * rise}
          stroke={SHIELD}
          strokeWidth={0.3}
          strokeLinecap="round"
        />
      </Bay>
      <div className="ss-practice">
        <p className="ss-words">The beam's slope is 2.</p>
        <Stepper label="Rise" value={rise} off={false} step={(by) => setRise(rise + by)} min={-4} max={4} />
        <Stepper label="Run" value={run} off={false} step={(by) => setRun(run + by)} min={1} max={4} />
        <p className="ss-words" role="status">
          {how === "parallel"
            ? "Parallel: same slope. Absorbed!"
            : how === "perpendicular"
              ? "Perpendicular: the slopes multiply to −1. Reflected!"
              : "Not parallel or perpendicular. It gets through."}
        </p>
      </div>
    </>
  );
}

/** A scan along y = x + 1, with what it counted on each side. */
const SidesScene = () => (
  <Bay>
    <Beam from={[-3, -2]} toward={[1, 2]} slot={0} dashed />
    <Treasure at={[-4, 2]} slot={1} />
    <Treasure at={[0, 4]} slot={2} />
    <Treasure at={[3, -2]} slot={1} />
    <Ship at={[-3, -2]} slot={0} />
    <g className="ss-late" fontSize={1} fill="var(--fg)" stroke="none">
      <text x={-3} y={-4}>
        2 above
      </text>
      <text x={0.8} y={4.5}>
        1 below
      </text>
    </g>
  </Bay>
);

/** What one kind of storm does: a chosen beam, dashed, and where it goes. */
function StormScene({ storm }: { storm: Storm }) {
  const from: Point = [3, 1];
  if (storm === "drift")
    return (
      <Bay>
        <Beam from={[-3, -4]} toward={[-1, 0]} slot={0} dashed />
        <path d="M-1 0H2V2" fill="none" stroke={C.YELLOW} strokeWidth={0.12} strokeDasharray="0.25 0.2" />
        <g opacity={0.35}>
          <Treasure at={[-1, 0]} slot={1} />
        </g>
        <g className="ss-late">
          <Treasure at={[2, -2]} slot={1} />
        </g>
        <Ship at={[-3, -4]} slot={0} />
      </Bay>
    );
  const mirror = storm === "mirror";
  const to: Point = mirror ? [-3, 1] : [1, 3];
  return (
    <Bay>
      <line
        x1={mirror ? 0 : -6}
        y1={mirror ? -6 : 6}
        x2={mirror ? 0 : 6}
        y2={mirror ? 6 : -6}
        stroke={MANIM.PURPLE_A}
        strokeWidth={0.16}
        strokeDasharray="0.5 0.35"
      />
      <Beam from={from} toward={[from[0] + 1, from[1] + 2]} slot={0} dashed />
      <Beam from={to} toward={mirror ? [to[0] - 1, to[1] + 2] : [to[0] + 2, to[1] + 1]} slot={0} />
      <Ship at={from} slot={0} />
      <g opacity={0.5}>
        <Ship at={to} slot={0} />
      </g>
    </Bay>
  );
}
