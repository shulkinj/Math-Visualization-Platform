import { createElement, use, useState } from "react";
import type { HostSession } from "../../multiplayer/hostSession";
import { getGameMeta, loadHostScreen } from "../../multiplayer/registry";
import { Countdown } from "../Countdown";
import { useSession } from "../useSession";
import { Players } from "./Players";
import { Standings } from "./Standings";
import { useHiddenWarning, useKeepAwake } from "./useKeepAwake";

/** The projector during a game: the game's own screen, with a slim bar of controls. */
export function HostPlay({ session }: { session: HostSession }) {
  useSession(session);
  useKeepAwake();
  const [wasHidden, dismissHidden] = useHiddenWarning();
  const [podId, setPodId] = useState(1);
  const [ending, setEnding] = useState(false);
  const [showPlayers, setShowPlayers] = useState(false);

  const game = session.game!;
  const pods = game.pods;
  const current = pods.some((p) => p.id === podId) ? podId : pods[0].id;
  const pod = session.podView(current)!;
  const screen = use(loadHostScreen(game.id));
  const { debriefPrompts } = getGameMeta(game.id)!;

  return (
    <div className="mp-play">
      <header className="mp-bar">
        <strong>{game.title}</strong>
        <span className="hint">
          Room <span className="mp-code-small">{session.code}</span>
        </span>
        <span className="mp-phase">{session.paused ? "Paused" : pod.finished ? "Finished" : pod.phase.label}</span>
        {!pod.finished && pod.phase.endsAt !== null && (
          <Countdown remaining={() => Math.max(0, pod.phase.endsAt! - session.clock())} paused={session.paused} />
        )}
        <span className="spacer" />
        <button className="primary" onClick={() => session.setPaused(!session.paused)}>
          {session.paused ? "Resume" : "Pause"}
        </button>
        <button onClick={() => session.skipPhase(current)} disabled={pod.finished}>
          Next step
        </button>
        {pods.length > 1 && <button onClick={() => session.skipPhase()}>Next step, all boards</button>}
        <button
          aria-pressed={session.showLeaderboard}
          onClick={() => session.setShowLeaderboard(!session.showLeaderboard)}
        >
          Leaderboard
        </button>
        <button aria-pressed={showPlayers} onClick={() => setShowPlayers(!showPlayers)}>
          Students
        </button>
        <select
          aria-label="Discussion question"
          style={{ width: "auto", maxWidth: 190 }}
          value={session.debrief ?? ""}
          onChange={(e) => session.setDebrief(e.target.value || null)}
        >
          <option value="">Discussion question…</option>
          {debriefPrompts.map((q) => (
            <option key={q}>{q}</option>
          ))}
        </select>
        {ending ? (
          <>
            <button className="danger" onClick={() => session.endGame()}>
              End for everyone
            </button>
            <button onClick={() => setEnding(false)}>Keep playing</button>
          </>
        ) : (
          <button onClick={() => setEnding(true)}>End game</button>
        )}
      </header>

      {pods.length > 1 && (
        <nav className="mp-pods" aria-label="Boards">
          {pods.map((p) => {
            const v = session.podView(p.id)!;
            return (
              <button key={p.id} aria-pressed={p.id === current} onClick={() => setPodId(p.id)}>
                Board {p.id} <span className="hint">{v.finished ? "Finished" : v.phase.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {session.link === "reconnecting" && <p className="mp-banner bad">Connection lost. Trying again…</p>}
      {wasHidden && (
        <p className="mp-banner">
          This tab was hidden for a while. The game runs here, so keep it showing: browsers slow down hidden tabs.{" "}
          <button onClick={dismissHidden}>OK</button>
        </p>
      )}
      {session.held.map((h) => (
        <p className="mp-banner" key={h.id}>
          <strong>{h.name}</strong> wrote: “{h.text}”{" "}
          <button className="primary" onClick={() => session.moderate(h.id, true)}>
            Allow
          </button>{" "}
          <button onClick={() => session.moderate(h.id, false)}>Reject</button>
        </p>
      ))}
      {session.debrief && <p className="mp-debrief">{session.debrief}</p>}

      <div className="mp-play-body">
        <div className="mp-game">
          {createElement(screen, {
            key: current,
            view: pod.view,
            choose: (choice: unknown) => session.choose(choice),
            remaining: () => (pod.phase.endsAt === null ? null : Math.max(0, pod.phase.endsAt - session.clock())),
            clock: () => session.clock(),
          })}
        </div>
        {(session.showLeaderboard || showPlayers) && (
          <aside className="mp-side">
            {showPlayers && (
              <>
                <h2>Students</h2>
                <Players session={session} />
                {session.waiting.length > 0 && (
                  <p className="hint">Waiting for a space: {session.waiting.map((p) => p.name).join(", ")}</p>
                )}
                <label className="row mp-check">
                  <input
                    type="checkbox"
                    checked={session.locked}
                    onChange={(e) => session.setLocked(e.target.checked)}
                  />
                  Lock the room
                </label>
              </>
            )}
            {session.showLeaderboard && (
              <>
                <h2>Leaderboard</h2>
                <Standings rows={session.standings()} showPod={pods.length > 1} />
              </>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
