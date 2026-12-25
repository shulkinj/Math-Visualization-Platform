import { useState } from "react";
import type { HostSession, RoomPlayer } from "../../multiplayer/hostSession";
import { NAME_LENGTH } from "../../multiplayer/protocol";

/** Everyone in the room. Click a name to rename or remove that student. */
export function Players({ session }: { session: HostSession }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const chosen = session.named.find((p) => p.id === openId);
  return (
    <div>
      <ul className="mp-chips">
        {session.named.map((p) => (
          <li key={p.id}>
            <button
              className={`mp-chip${p.online ? "" : " away"}`}
              aria-expanded={p.id === openId}
              onClick={() => setOpenId(p.id === openId ? null : p.id)}
            >
              {p.name}
              {!p.online && " (away)"}
            </button>
          </li>
        ))}
      </ul>
      {chosen && <EditPlayer key={chosen.id} player={chosen} session={session} close={() => setOpenId(null)} />}
    </div>
  );
}

function EditPlayer({ player, session, close }: { player: RoomPlayer; session: HostSession; close: () => void }) {
  const [name, setName] = useState(player.name ?? "");
  const [problem, setProblem] = useState<string | null>(null);
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const why = session.rename(player.id, name);
    setProblem(why);
    if (!why) close();
  };
  return (
    <form className="mp-panel" onSubmit={save}>
      <div className="row">
        <input
          type="text"
          aria-label="New name"
          value={name}
          maxLength={NAME_LENGTH.max}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit">Rename</button>
        <button type="button" className="danger" onClick={() => (session.kick(player.id), close())}>
          Remove
        </button>
      </div>
      {problem && <div className="control-error">{problem}</div>}
    </form>
  );
}
