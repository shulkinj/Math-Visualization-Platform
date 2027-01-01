import { createElement, Suspense, use, useEffect, useState } from "react";
import { Link } from "react-router";
import { loadPlayerScreen } from "../../multiplayer/registry";
import type { SoloGame } from "../../multiplayer/soloGame";
import { Countdown } from "../Countdown";
import { Note } from "../Note";
import { Podium } from "../Podium";
import { useSession } from "../useSession";

export const Home = () => (
  <p>
    <Link to="/play">All games</Link>
  </p>
);

/** One person's game, alone or against bots, from start to finish. */
export function Playing({
  solo,
  title,
  again,
  leave,
  practice,
}: {
  solo: SoloGame;
  title: string;
  again: () => void;
  leave: () => void;
  /** The game's own bots are playing, and its last screen shows how everyone did. */
  practice?: boolean;
}) {
  useSession(solo);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    solo.run();
    return () => solo.stop();
  }, [solo]);

  if (solo.finished && !practice) return <Result solo={solo} again={again} leave={leave} />;
  return (
    <div className="mp-play mp-touch">
      <header className="mp-bar">
        <strong>{title}</strong>
        <span className="hint">You're {solo.players[0].name}</span>
        <span className="spacer" />
        <span className="mp-phase">{solo.phase.label}</span>
        <Countdown remaining={solo.remainingMs} />
        <span className="spacer" />
        {practice && !solo.finished && !solo.phase.choosing && (
          <button className="primary" onClick={solo.skip}>
            Next
          </button>
        )}
        {solo.finished ? (
          <>
            <button className="primary" onClick={again}>
              Play again
            </button>
            <button onClick={leave}>Change the setup</button>
          </>
        ) : leaving ? (
          <>
            <button className="danger" onClick={leave}>
              Yes, leave
            </button>
            <button onClick={() => setLeaving(false)}>Stay</button>
          </>
        ) : (
          <button onClick={() => setLeaving(true)}>Leave game</button>
        )}
      </header>
      <Note note={solo.note} />
      <main className="mp-play-body">
        <Suspense fallback={<div className="center-message hint">Loading the game…</div>}>
          <Screen solo={solo} />
        </Suspense>
      </main>
    </div>
  );
}

function Screen({ solo }: { solo: SoloGame }) {
  return createElement(use(loadPlayerScreen(solo.gameId)), {
    view: solo.view,
    me: solo.me,
    act: solo.act,
    paused: false,
  });
}

function Result({ solo, again, leave }: { solo: SoloGame; again: () => void; leave: () => void }) {
  const { standings, me } = solo;
  const mine = standings.find((s) => s.id === me)!;
  const alone = standings.length === 1;
  const top = standings[0].score;
  const tied = standings.filter((s) => s.score === top).length > 1;
  return (
    <div className="center-message mp-touch">
      <h1>{alone || mine.score < top ? `You scored ${mine.score}.` : tied ? "You tied for first!" : "You won!"}</h1>
      {!alone && (
        <>
          <Podium top={standings.slice(0, 3).map((s) => (s.id === me ? { ...s, name: `${s.name} (you)` } : s))} />
          <table className="mp-table mp-solo">
            <tbody>
              {standings.map((s) => (
                <tr key={s.id}>
                  <td>
                    {s.name}
                    {s.id === me && " (you)"}
                  </td>
                  <td>{s.score}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <div className="row mp-actions">
        <button className="primary mp-big" onClick={again}>
          Play again
        </button>
        <button className="mp-big" onClick={leave}>
          Change the setup
        </button>
      </div>
      <Home />
    </div>
  );
}
