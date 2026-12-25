import { minus, place } from "../EquationBox";
import { Tex } from "../../../components/Tex";
import { lineTex, lineText, slopeTex, type Direction } from "../../../core/math";
import { equationOf, type Point } from "../board";
import { driftOf, effectiveLine, stormAt, type Storm, type StormEntry } from "./events";
import type { HostView } from "./game";
import { ABSORBED, REFLECTED, type LogEntry } from "./rules";

export { place } from "../EquationBox";
export const coinsText = (n: number) => `${n} ${n === 1 ? "coin" : "coins"}`;
export const vaultsHit = (n: number) => (n === 0 ? "no vaults" : `${n} ${n === 1 ? "vault" : "vaults"} hit`);
/** Someone may have left since a line was fired. */
export const nameIn = (view: HostView, id: string) => view.players.find((p) => p.id === id)?.name ?? "someone who left";

export const STORM_TEXT: Record<Storm, { name: string; does: string; think: string }> = {
  mirror: {
    name: "Mirror storm",
    does: "Every line reflects across the y-axis, and so does the ship it comes from.",
    think: "What happens to your slope? Which slope will you need?",
  },
  swap: {
    name: "Swap storm",
    does: "Every line reflects across y = x, so x and y trade places.",
    think: "Rise and run trade places too. What does that do to your slope?",
  },
  drift: {
    name: "Drift",
    does: "Every vault shifts before the shots land.",
    think: "A line that held a vault keeps its slope. What happens to its y-intercept?",
  },
};

/** "right 3, down 2" */
export const wayOf = ([dx, dy]: Point): string =>
  [dx && `${dx > 0 ? "right" : "left"} ${Math.abs(dx)}`, dy && `${dy > 0 ? "up" : "down"} ${Math.abs(dy)}`]
    .filter(Boolean)
    .join(", ");
export const vector = ([dx, dy]: Point) => `(${dx > 0 ? "+" : ""}${minus(dx)}, ${dy > 0 ? "+" : ""}${minus(dy)})`;
export const stormTitle = (e: StormEntry): string => {
  const drift = driftOf(e);
  return STORM_TEXT[e[1]].name + (drift ? ` ${vector(drift)}` : "");
};

/** What a storm did to one chosen line, as equations. Nothing on a calm volley. */
export function Flight({ view, volley, from, d }: { view: HostView; volley: number; from: Point; d: Direction }) {
  const storm = stormAt(view.storms, volley);
  if (!storm) return null;
  const drift = driftOf(storm);
  if (drift)
    return (
      <span className="ss-flight">
        Before the drift, vaults here were on <Equation from={[from[0] - drift[0], from[1] - drift[1]]} d={d} />
      </span>
    );
  const to = effectiveLine(storm, from, d);
  if (lineText(equationOf(to.from, to)) === lineText(equationOf(from, d)))
    return (
      <span className="ss-flight">
        The {STORM_TEXT[storm[1]].name.toLowerCase()} didn't change it: this line is its own reflection
      </span>
    );
  return (
    <span className="ss-flight">
      The {STORM_TEXT[storm[1]].name.toLowerCase()} bent it to <Equation from={to.from} d={to} />
    </span>
  );
}

/** An exact equation, readable aloud. */
export function Equation({ from, d }: { from: Point; d: Direction }) {
  const line = equationOf(from, d);
  return (
    <>
      <span aria-hidden="true">
        <Tex>{lineTex(line)}</Tex>
      </span>
      <span className="ss-sr">{lineText(line)}</span>
    </>
  );
}

/** "slope 3/2 through (−8, −2)" */
export function SlopeAndPoint({ from, d }: { from: Point; d: Direction }) {
  if (d.run === 0) return <>vertical line through {place(from)}</>;
  return (
    <>
      slope <Tex>{slopeTex(equationOf(from, d))}</Tex> through {place(from)}
    </>
  );
}

/** What a line of your own told you. */
export function outcome(view: HostView, entry: LogEntry): string {
  const [volley, kind] = entry;
  if (kind === "scan") return entry[4] ? "Yes, a vault is on this line" : "No vault on this line";
  if (!entry[4].length) return "Missed";
  return entry[4]
    .map(([owner, coins, how]) => {
      const p = view.players.find((x) => x.id === owner);
      const moved = p && p.since > volley ? " (has moved since)" : "";
      return `${nameIn(view, owner)}: ${
        how === ABSORBED
          ? "absorbed, because their shield has the same slope"
          : how === REFLECTED
            ? `reflected, because their shield is perpendicular${coins ? `. You paid ${coinsText(-coins)}` : ""}`
            : how
              ? "burned, no coins"
              : `+${coinsText(coins)}`
      }${moved}`;
    })
    .join(". ");
}
