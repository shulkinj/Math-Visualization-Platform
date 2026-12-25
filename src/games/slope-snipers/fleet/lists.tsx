import type { Point } from "../board";
import { Badge } from "../identity";
import { lineKey } from "./FleetBoard";
import type { HostView } from "./game";
import { Equation, Flight, place, SlopeAndPoint, vaultsHit } from "./text";

/** This volley's fired lines as exact equations. Tap one to single it out on the board. */
export function PublicLines({
  view,
  focus,
  setFocus,
}: {
  view: HostView;
  focus: string | null;
  setFocus: (key: string | null) => void;
}) {
  const rows = view.scorch.flatMap((s) =>
    s.shots
      .filter(([volley]) => volley === view.round)
      .map(([, rise, run, hits]) => ({ from: s.from, slot: s.slot, d: { rise, run }, hits })),
  );
  if (!rows.length) return <p className="hint">Nobody fired this time.</p>;
  return (
    <ul className="ss-replay ss-late">
      {rows.map(({ from, slot, d, hits }) => {
        const key = lineKey(from, d);
        return (
          <li key={key}>
            <button aria-pressed={focus === key} onClick={() => setFocus(focus === key ? null : key)}>
              <Badge slot={slot} />
              <span className="ss-through">
                <SlopeAndPoint from={from} d={d} />
              </span>
              <span className={hits ? "ss-points" : "ss-how"}>{vaultsHit(hits)}</span>
              <span className="ss-eq">
                <Equation from={from} d={d} />
                <Flight view={view} volley={view.round} from={from} d={d} />
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Everyone's coins, most first. */
export function Coins({ view, me }: { view: HostView; me?: string }) {
  const rows = [...view.players].sort((a, b) => b.coins - a.coins);
  return (
    <ul className="ss-roster">
      {rows.map((p) => (
        <li key={p.id}>
          {p.slot !== null && <Badge slot={p.slot} />}
          <span className="ss-who">
            {p.name}
            {p.id === me && " (you)"}
          </span>
          <span className="ss-status">
            {!p.base
              ? "next volley"
              : p.vaults
                ? p.vaults.map((v: Point) => place(v)).join(" ")
                : !p.here
                  ? "away"
                  : p.done
                    ? "✓ ready"
                    : ""}
          </span>
          <span className="ss-points">{p.base ? p.coins : ""}</span>
        </li>
      ))}
    </ul>
  );
}
