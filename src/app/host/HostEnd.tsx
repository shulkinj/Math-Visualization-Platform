import { createElement, Suspense, use, useState } from "react";
import { useNavigate } from "react-router";
import type { HostSession } from "../../multiplayer/hostSession";
import { getGameMeta, loadHostScreen } from "../../multiplayer/registry";
import { Podium } from "../Podium";
import { useSession } from "../useSession";
import { useHostStore } from "./hostStore";
import { Standings } from "./Standings";

/** After a game: podium, each board's results, and what next. */
export function HostEnd({ session }: { session: HostSession }) {
  useSession(session);
  const { clear } = useHostStore();
  const navigate = useNavigate();
  const game = session.game!;
  const [showBoards, setShowBoards] = useState(false);
  return (
    <div className="mp-page">
      <h1>{game.title}: results</h1>
      <Podium top={session.podium()} />
      <div className="row mp-actions">
        <button
          className="primary mp-big"
          disabled={session.named.length < getGameMeta(game.id)!.minPlayers}
          onClick={() => session.playAgain()}
        >
          Play again
        </button>
        <button className="mp-big" onClick={() => (session.backToLobby(), navigate("/host"))}>
          Pick another game
        </button>
        <button onClick={() => (session.closeRoom(), clear(), navigate("/host"))}>Close room</button>
      </div>
      <h2>Talk about it</h2>
      <ul className="mp-lead">
        {getGameMeta(game.id)!.debriefPrompts.map((q) => (
          <li key={q}>{q}</li>
        ))}
      </ul>
      <details onToggle={(e) => setShowBoards(e.currentTarget.open)}>
        <summary>Show how the boards ended</summary>
        {showBoards && (
          <Suspense fallback={null}>
            <FinalBoards session={session} />
          </Suspense>
        )}
      </details>
      <div className="cards">
        {game.pods.map((p) => (
          <section key={p.id} className="mp-panel">
            <h2>{game.pods.length > 1 ? `Board ${p.id}` : "Everyone"}</h2>
            <Standings rows={session.standings(p.id)} />
          </section>
        ))}
      </div>
    </div>
  );
}

function FinalBoards({ session }: { session: HostSession }) {
  const game = session.game!;
  const screen = use(loadHostScreen(game.id));
  return game.pods.map((p) => (
    <section key={p.id}>
      {game.pods.length > 1 && <h2>Board {p.id}</h2>}
      <div className="mp-final">{createElement(screen, { view: session.podView(p.id)!.view })}</div>
    </section>
  ));
}
