import { Link } from "react-router";
import { maxPodSize } from "../../multiplayer/game";
import type { HostSession } from "../../multiplayer/hostSession";
import { shareBots, splitIntoPods } from "../../multiplayer/pods";
import { useSession } from "../useSession";
import { useHostStore } from "./hostStore";
import { JoinPanel } from "./JoinPanel";
import { BotOptions, GameOptions, RoomOptions } from "./Options";
import { useSetup } from "./useSetup";
import { Players } from "./Players";
import { useKeepAwake } from "./useKeepAwake";

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The room is open: the code for the board, and who has joined. */
export function Lobby({ session, gameId }: { session: HostSession; gameId: string }) {
  useSession(session);
  useKeepAwake();
  const { def, values, bots, notes } = useSetup(gameId, "class");
  const { clear, teams } = useHostStore();
  const { named } = session;
  const naming = session.players.size - named.length;
  const { minPlayers } = def.meta;
  const max = maxPodSize(def, values);
  const pods = splitIntoPods(named, max).map((p) => p.length);
  const shares = shareBots(pods, bots.count, max);
  const sizes = [...new Set(pods.map((n, i) => n + shares[i]))].sort((a, b) => a - b);
  const seated = shares.reduce((a, b) => a + b, 0);
  const missing = Math.max(1 - named.length, minPlayers - named.length - bots.count);

  return (
    <div className="mp-lobby">
      <JoinPanel session={session} />

      <section className="mp-side">
        <h1>{def.meta.title}</h1>
        {session.link === "reconnecting" && <p className="mp-banner bad">Connection lost. Trying again…</p>}
        <h2 aria-live="polite">
          {named.length} {named.length === 1 ? "student" : "students"}
          {naming > 0 && <span className="hint"> · {naming} choosing a name</span>}
        </h2>
        <Players session={session} />
        <button
          className="primary mp-big"
          disabled={!session.canStart(def, bots.count)}
          onClick={() => session.start(def, values, teams, bots)}
        >
          Start
        </button>
        {notes(named.length).map((n) => (
          <p key={n} className="hint" role="status">
            {n}
          </p>
        ))}
        <p className="hint">
          {missing > 0
            ? `Needs ${missing} more ${missing === 1 ? "player" : "players"}.${named.length > 0 ? " You can add a bot below." : ""}`
            : pods.length === 1
              ? `Everyone plays on one board${seated > 0 ? `, with ${count(seated, "bot")}` : ""}.`
              : `${pods.length} boards of ${sizes.join(" or ")}${seated > 0 ? `, with ${count(seated, "bot")} in all` : ""}.`}
          {missing <= 0 && seated < bots.count && ` There's no room for ${bots.count - seated} of the bots.`}
        </p>
        <BotOptions gameId={gameId} way="class" />
        <label className="row mp-check">
          <input type="checkbox" checked={session.locked} onChange={(e) => session.setLocked(e.target.checked)} />
          Lock the room (no new students)
        </label>
        <details>
          <summary>Options</summary>
          <RoomOptions gameId={gameId} />
          <GameOptions gameId={gameId} way="class" />
        </details>
        <div className="row">
          <Link to="/host">Choose another game</Link>
          <button onClick={() => (session.closeRoom(), clear())}>Close room</button>
        </div>
      </section>
    </div>
  );
}
