import { Badge } from "./identity";
import type { HostView } from "./classic";

/** The players on this board, with points so far and who is done with this step. */
export function Roster({ view, me }: { view: HostView; me?: string }) {
  return (
    <ul className="ss-roster">
      {view.players.map((p) => (
        <li key={p.id}>
          {p.slot !== null && <Badge slot={p.slot} />}
          <span className="ss-who">
            {p.name}
            {p.id === me && " (you)"}
          </span>
          <span className="ss-status">
            {!p.base
              ? "next round"
              : !p.here
                ? "away"
                : p.done
                  ? view.phase === "aim"
                    ? "✓ locked in"
                    : "✓ ready"
                  : ""}
          </span>
          <span className="ss-points">{p.score}</span>
        </li>
      ))}
    </ul>
  );
}
