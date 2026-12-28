import { useEffect, useLayoutEffect } from "react";
import { Link, Navigate, useParams } from "react-router";
import { SiteFooter } from "../../components/SiteFooter";
import type { HostSession } from "../../multiplayer/hostSession";
import { getGameMeta, listGames } from "../../multiplayer/registry";
import { NotFound } from "../common";
import "../multiplayer.css";
import { useSession } from "../useSession";
import { HostEnd } from "./HostEnd";
import { HostPlay } from "./HostPlay";
import { GamePage } from "./GamePage";
import { useHostStore, type Way } from "./hostStore";
import { Lobby } from "./Lobby";

/**
 * `#/game/:gameId`: a game's one page, then its room. `#/host/:gameId` and `#/solo/:gameId` are the same page with the
 * switch set by `way`. `#/host` is for choosing the next game while a room is open.
 */
export default function HostApp({ way }: { way?: Way }) {
  const { gameId } = useParams();
  const { session, saved, problem, setWay } = useHostStore();
  useLayoutEffect(() => {
    if (way) setWay(way);
  }, [way, gameId, setWay]);
  if (gameId && !getGameMeta(gameId)) return <NotFound message={`No game called "${gameId}".`} />;
  if (session) return <Hosting session={session} gameId={gameId} />;
  if (gameId) return <GamePage key={gameId} gameId={gameId} saved={<SavedRoom />} problem={<Problem />} />;
  if (!saved && !problem) return <Navigate to="/play" replace />;
  return (
    <div className="mp-page">
      <Problem />
      <SavedRoom />
      <GamePicker />
    </div>
  );
}

function Hosting({ session, gameId }: { session: HostSession; gameId?: string }) {
  useSession(session);
  const { clear } = useHostStore();

  useEffect(() => {
    const save = () => session.save();
    window.addEventListener("pagehide", save);
    return () => window.removeEventListener("pagehide", save);
  }, [session]);

  if (session.ended)
    return (
      <div className="center-message">
        <h2>{session.ended === "replaced" ? "You're hosting this room in another tab." : "This room has closed."}</h2>
        {session.ended === "expired" && <p className="hint">Rooms close after 4 hours.</p>}
        <button className="primary" onClick={clear}>
          Start over
        </button>
      </div>
    );
  if (session.stage === "play") return <HostPlay session={session} />;
  if (session.stage === "end") return <HostEnd session={session} />;
  if (gameId) return <Lobby session={session} gameId={gameId} />;
  return (
    <div className="mp-page">
      <p className="mp-banner">
        Room <strong className="mp-code-small">{session.code}</strong> is open with {session.named.length}{" "}
        {session.named.length === 1 ? "student" : "students"}. Choose the next game.
      </p>
      <GamePicker />
    </div>
  );
}

function Problem() {
  const { problem } = useHostStore();
  if (!problem) return null;
  return (
    <div className="mp-banner bad" role="alert">
      {problem}
      {problem.startsWith("Can't reach") && (
        <div className="hint">
          Games need the game server. On a school network without internet, start it with{" "}
          <code>npm run relay:local</code>.
        </div>
      )}
    </div>
  );
}

function SavedRoom() {
  const { saved, resume, clear, busy } = useHostStore();
  if (!saved) return null;
  return (
    <div className="mp-banner">
      <div>
        You were hosting room <strong className="mp-code-small">{saved.code}</strong>
        {saved.game ? `, playing ${saved.game.title}` : ""}.
      </div>
      <div className="row">
        <button className="primary" onClick={() => void resume()} disabled={busy}>
          {busy ? "Opening…" : "Go back to it"}
        </button>
        <button onClick={clear}>Forget it</button>
      </div>
    </div>
  );
}

function GamePicker() {
  return (
    <>
      <h1>Classroom games</h1>
      <p className="hint">Pick a game. Students join from their own computers with a short code.</p>
      <div className="cards">
        {listGames().map((g) => (
          <Link key={g.id} className="card" to={`/game/${g.id}`}>
            <h3>{g.title}</h3>
            <p>{g.blurb}</p>
            <div className="tags">
              <span className="tag">{g.topic}</span>
              <span className="tag">{g.genres[0]}</span>
              <span className="tag">about {g.estimatedMinutes} min</span>
            </div>
          </Link>
        ))}
      </div>
      <p>
        <Link to="/play">All games</Link>
      </p>
      <SiteFooter />
    </>
  );
}
