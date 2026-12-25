import { Component, createElement, Suspense, use, useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { nameChoices } from "../../multiplayer/names";
import type { PlayerSession } from "../../multiplayer/playerSession";
import { NAME_LENGTH, normalizeRoomCode, ROOM_CODE_LENGTH, secureRandom } from "../../multiplayer/protocol";
import { loadPlayerScreen } from "../../multiplayer/registry";
import { Countdown } from "../Countdown";
import "../multiplayer.css";
import { Podium } from "../Podium";
import { useSession } from "../useSession";
import { usePlayStore } from "./playStore";

/** `#/play` and `#/play/:code`: a student's whole experience. */
export default function PlayApp() {
  const { code: raw } = useParams();
  const code = raw ? normalizeRoomCode(raw) : null;
  const store = usePlayStore();
  const { join } = store;

  useEffect(() => {
    if (code) void join(code);
  }, [code, join]);

  if (store.session && code) return <InRoom key={code} session={store.session} />;
  if (code && !store.problem) return <Message title="Joining…" />;
  return <EnterCode problem={store.problem ?? (raw && !code ? "Room codes are 4 letters." : null)} failed={code} />;
}

function Message({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="center-message mp-touch" role="status">
      <h1>{title}</h1>
      {children}
    </div>
  );
}

function EnterCode({ problem, failed }: { problem: string | null; failed: string | null }) {
  const navigate = useNavigate();
  const { reset, join } = usePlayStore();
  const [text, setText] = useState(failed ?? "");
  const [bad, setBad] = useState(false);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = normalizeRoomCode(text);
    if (!code) return setBad(true);
    reset();
    if (code === failed) void join(code);
    else navigate(`/play/${code}`);
  };
  return (
    <form className="center-message mp-touch" onSubmit={submit}>
      <h1>Join a game</h1>
      <label htmlFor="room-code">Type the code on the board</label>
      <input
        id="room-code"
        className="mp-code-input"
        type="text"
        value={text}
        maxLength={ROOM_CODE_LENGTH + 2}
        autoFocus
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        onChange={(e) => (setText(e.target.value.toUpperCase()), setBad(false))}
      />
      <button className="primary mp-big" type="submit">
        Join
      </button>
      <p className="control-error" role="alert">
        {bad ? "Codes are 4 letters, with no vowels." : problem}
      </p>
      <p>
        No code? <Link to="/solo">Play against bots</Link>
      </p>
    </form>
  );
}

const ENDED: Record<NonNullable<PlayerSession["ended"]>, string> = {
  kicked: "Your teacher removed you from the game.",
  ended: "Your teacher closed the room. Thanks for playing!",
  expired: "This room has closed.",
  replaced: "You're playing in another tab.",
  left: "You left the game.",
  lost: "You've been disconnected.",
};

function InRoom({ session }: { session: PlayerSession }) {
  useSession(session);
  const navigate = useNavigate();
  const { reset } = usePlayStore();
  const [leaving, setLeaving] = useState(false);
  const { state } = session;

  if (session.ended)
    return (
      <Message title={ENDED[session.ended]}>
        <button className="mp-big" onClick={() => (reset(), navigate("/play"))}>
          Join a game
        </button>
      </Message>
    );
  if (!state) return <Message title={session.hostOnline ? "Joining…" : "Waiting for your teacher…"} />;

  const playing = state.stage === "play";
  return (
    <div className="mp-play mp-touch">
      <header className="mp-bar">
        <strong>{state.name ?? "Choose your name"}</strong>
        {state.pod && <span className="hint">Board {state.pod}</span>}
        <span className="spacer" />
        {playing && state.phase && (
          <>
            <span className="mp-phase">{state.phase.label}</span>
            <Countdown remaining={() => session.remainingMs()} paused={state.paused || !session.hostOnline} />
          </>
        )}
        <span className="spacer" />
        {leaving ? (
          <>
            <button className="danger" onClick={() => session.leave()}>
              Yes, leave
            </button>
            <button onClick={() => setLeaving(false)}>Stay</button>
          </>
        ) : (
          <button onClick={() => setLeaving(true)}>Leave game</button>
        )}
      </header>

      <div role="status">
        {session.link === "reconnecting" ? (
          <p className="mp-banner bad">Lost the connection. Reconnecting… your seat is saved.</p>
        ) : !session.hostOnline ? (
          <p className="mp-banner">Waiting for your teacher…</p>
        ) : state.paused ? (
          <p className="mp-banner">Paused. Eyes up front!</p>
        ) : null}
      </div>
      {state.debrief && <p className="mp-debrief">{state.debrief}</p>}
      <Note session={session} />

      <main className="mp-play-body">
        {state.stage === "name" && <ChooseName session={session} />}
        {state.stage === "lobby" && (
          <Message title={`You're in, ${state.name}!`}>
            <p className="mp-lead">Look for your name on the board. The game starts soon.</p>
          </Message>
        )}
        {state.stage === "waiting" && (
          <Message title="Every board is full right now.">
            <p className="mp-lead">You'll join as soon as there's a space, or in the next game.</p>
          </Message>
        )}
        {state.stage === "end" && state.result && (
          <Message title={`You scored ${state.result.score} ${state.result.score === 1 ? "point" : "points"}!`}>
            <Podium top={state.result.podium} />
            <p className="hint">Stay here for the next game.</p>
          </Message>
        )}
        {playing && state.game && (
          <GameBoundary key={state.game.id}>
            <Suspense fallback={<Message title="Loading the game…" />}>
              <Game session={session} gameId={state.game.id} />
            </Suspense>
          </GameBoundary>
        )}
      </main>
    </div>
  );
}

function Game({ session, gameId }: { session: PlayerSession; gameId: string }) {
  const { view, paused } = session.state!;
  return createElement(use(loadPlayerScreen(gameId)), {
    view,
    me: session.transport.playerId,
    act: session.act,
    paused: !!paused || !session.hostOnline,
  });
}

/** If the game can't load (patchy Wi-Fi), offer to try again without losing the seat. */
class GameBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Message title="The game didn't load.">
        <button className="primary mp-big" onClick={() => location.reload()}>
          Try again
        </button>
      </Message>
    );
  }
}

/** A short message from the game, shown for a few seconds. */
function Note({ session }: { session: PlayerSession }) {
  const { note } = session;
  const [hidden, setHidden] = useState(0);
  const n = note?.n ?? 0;
  useEffect(() => {
    if (!n) return;
    const t = setTimeout(() => setHidden(n), 5000);
    return () => clearTimeout(t);
  }, [n]);
  return (
    <div role="status" aria-live="polite">
      {note && note.n > hidden && <p className="mp-note">{note.text}</p>}
    </div>
  );
}

function ChooseName({ session }: { session: PlayerSession }) {
  const { nameMode, nameProblem } = session.state!;
  const [choices, setChoices] = useState(() => nameChoices(secureRandom, 6));
  const [typed, setTyped] = useState("");
  // Waiting for the teacher's browser to say yes or no.
  const [sentAt, setSentAt] = useState(-1);
  const waiting = sentAt === session.getVersion();
  const submit = (name: string) => {
    session.submitName(name);
    setSentAt(session.getVersion());
  };
  return (
    <div className="center-message">
      <h1>What should we call you?</h1>
      {nameMode === "generated" ? (
        <>
          <div className="mp-names">
            {choices.map((n) => (
              <button key={n} disabled={waiting} onClick={() => submit(n)}>
                {n}
              </button>
            ))}
          </div>
          <button disabled={waiting} onClick={() => setChoices(nameChoices(secureRandom, 6))}>
            Show me other names
          </button>
        </>
      ) : (
        <form className="row" onSubmit={(e) => (e.preventDefault(), submit(typed))}>
          <input
            type="text"
            aria-label="Your name"
            autoFocus
            autoComplete="off"
            value={typed}
            minLength={NAME_LENGTH.min}
            maxLength={NAME_LENGTH.max}
            onChange={(e) => setTyped(e.target.value)}
          />
          <button className="primary" type="submit" disabled={waiting || typed.trim().length < NAME_LENGTH.min}>
            OK
          </button>
        </form>
      )}
      <p className="control-error" role="alert">
        {nameProblem}
      </p>
    </div>
  );
}
