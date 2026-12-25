import { Tex } from "../../components/Tex";
import { lineText, lineTex } from "../../core/math";
import { equationOf } from "./board";
import { Badge } from "./identity";
import type { HostView } from "./classic";

interface Props {
  view: HostView;
  me?: string;
  focus: string | null;
  setFocus: (id: string | null) => void;
}

/** After the reveal: everyone's line as an exact equation, and how it scored. Tap a row to single out that line. */
export function Replay({ view, me, focus, setFocus }: Props) {
  const rows = [...view.shots].sort((a, b) => b.points - a.points);
  return (
    <ul className="ss-replay ss-late">
      {rows.map((s) => {
        const p = view.players.find((x) => x.id === s.id);
        if (!p?.base) return null;
        const line = equationOf(p.base, s);
        return (
          <li key={s.id}>
            <button aria-pressed={focus === s.id} onClick={() => setFocus(focus === s.id ? null : s.id)}>
              <Badge slot={p.slot} />
              <span className="ss-who">
                {p.name}
                {p.id === me && " (you)"}
              </span>
              <span className="ss-points">+{s.points}</span>
              <span className="ss-eq">
                <span aria-hidden="true">
                  <Tex>{lineTex(line)}</Tex>
                </span>
                <span className="ss-sr">{lineText(line)}</span>
              </span>
              <span className="ss-how">{explain(s.won.length, s.lost.length, s.combo, s.wrote)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function explain(won: number, lost: number, combo: boolean, wrote = false): string {
  const parts = [];
  if (won + lost === 0) parts.push("no targets");
  if (won) parts.push(`${won} hit`);
  if (lost) parts.push(`${lost} destroyed`);
  if (combo) parts.push("combo +2");
  if (wrote) parts.push("equation +1");
  return parts.join(", ");
}
