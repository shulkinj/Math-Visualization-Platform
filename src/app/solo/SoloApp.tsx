import { createElement, Suspense, use, useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { Controls } from "../../components/Controls";
import { hashString } from "../../core/math";
import { resolveParams } from "../../core/params";
import type { ParamSchema } from "../../core/types";
import { maxPodSize, type BotLevel } from "../../multiplayer/game";
import { randomId } from "../../multiplayer/protocol";
import { getGameMeta, listGames, loadGame, loadPlayerScreen } from "../../multiplayer/registry";
import { SoloGame } from "../../multiplayer/soloGame";
import { NotFound } from "../common";
import { Countdown } from "../Countdown";
import "../multiplayer.css";
import { Podium } from "../Podium";
import { useSession } from "../useSession";

const LEVELS: { key: BotLevel; name: string; hint: string }[] = [
  { key: "easy", name: "Easy", hint: "They mostly guess. Good for learning the rules." },
  { key: "medium", name: "Medium", hint: "They go for points and remember their own clues." },
  { key: "hard", name: "Hard", hint: "They think about what everyone else will do, too." },
];

/** `#/solo` and `#/solo/:gameId`: one person against bots, with no room and no server. */
export default function SoloApp() {
  const { gameId } = useParams();
  const games = listGames().filter((g) => g.solo);
  // With one game to choose from, there's nothing to choose.
  const id = gameId ?? (games.length === 1 ? games[0].id : undefined);
  if (!id)
    return (
      <div className="mp-page">
        <h1>Play against bots</h1>
        <div className="cards">
          {games.map((g) => (
            <Link key={g.id} className="card" to={`/solo/${g.id}`}>
              <h3>{g.title}</h3>
              <p>{g.blurb}</p>
            </Link>
          ))}
        </div>
        <Home />
      </div>
    );
  if (!getGameMeta(id)?.solo) return <NotFound message={`You can't play "${id}" alone.`} />;
  return <OneGame key={id} gameId={id} />;
}

const Home = () => (
  <p>
    <Link to="/">All visualizations</Link>
  </p>
);

function OneGame({ gameId }: { gameId: string }) {
  const def = use(loadGame(gameId));
  const { bots: suggested, config: starts } = def.meta.solo!;
  // Kept here, so "Change the setup" comes back to the same choices.
  const [config, setConfig] = useState<Record<string, unknown>>(starts ?? {});
  const [bots, setBots] = useState(suggested);
  const [level, setLevel] = useState<BotLevel>("easy");
  const [solo, setSolo] = useState<SoloGame | null>(null);

  const values = resolveParams(def.config as ParamSchema, config) as Record<string, unknown>;
  const most = maxPodSize(def, values) - 1;
  const fewest = Math.max(1, def.meta.minPlayers - 1);
  const count = Math.max(fewest, Math.min(most, bots));
  const start = () =>
    setSolo(new SoloGame({ def, config: values, bots: count, level, seed: hashString(randomId(16)) }));

  if (solo)
    return <Playing key={solo.id} solo={solo} title={def.meta.title} again={start} leave={() => setSolo(null)} />;

  const { show = [], leaveOut = {} } = def.meta.solo!;
  const options = Object.entries(def.config as ParamSchema)
    .filter(([key]) => !def.hidesOption?.(key, values as never))
    .map(([key, o]) =>
      o.type === "select" ? [key, { ...o, options: o.options.filter((x) => !leaveOut[key]?.includes(x)) }] : [key, o],
    ) as [string, ParamSchema[string]][];
  const controls = (up: boolean) => (
    <Controls
      schema={Object.fromEntries(options.filter(([key]) => show.includes(key) === up))}
      values={values}
      onChange={(key, value) => setConfig({ ...config, [key]: value })}
      isLocked={() => false}
    />
  );
  return (
    <div className="mp-page">
      <h1>{def.meta.title}: play against bots</h1>
      <p className="mp-lead">{def.meta.blurb}</p>
      <form
        className="mp-panel mp-solo"
        onSubmit={(e) => {
          e.preventDefault();
          start();
        }}
      >
        <fieldset>
          <legend>Bots</legend>
          <div className="mp-levels">
            {LEVELS.map((l) => (
              <button key={l.key} type="button" aria-pressed={level === l.key} onClick={() => setLevel(l.key)}>
                {l.name}
              </button>
            ))}
          </div>
          <p className="hint" role="status">
            {LEVELS.find((l) => l.key === level)!.hint} They only see what you'd see in their place.
          </p>
        </fieldset>
        <label className="control">
          <div className="control-label">
            <span>How many bots</span>
            <span className="control-value">{count}</span>
          </div>
          <input type="range" min={fewest} max={most} value={count} onChange={(e) => setBots(Number(e.target.value))} />
        </label>
        {controls(true)}
        <button className="primary mp-big" type="submit">
          Start
        </button>
        <details>
          <summary>More options</summary>
          {controls(false)}
        </details>
      </form>
      <Home />
    </div>
  );
}

function Playing({
  solo,
  title,
  again,
  leave,
}: {
  solo: SoloGame;
  title: string;
  again: () => void;
  leave: () => void;
}) {
  useSession(solo);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    solo.run();
    return () => solo.stop();
  }, [solo]);

  if (solo.finished) return <Result solo={solo} again={again} leave={leave} />;
  return (
    <div className="mp-play mp-touch">
      <header className="mp-bar">
        <strong>{title}</strong>
        <span className="hint">You're {solo.players[0].name}</span>
        <span className="spacer" />
        <span className="mp-phase">{solo.phase.label}</span>
        <Countdown remaining={solo.remainingMs} />
        <span className="spacer" />
        {leaving ? (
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
  const top = standings[0].score;
  const tied = standings.filter((s) => s.score === top).length > 1;
  return (
    <div className="center-message mp-touch">
      <h1>{mine.score < top ? `You scored ${mine.score}.` : tied ? "You tied for first!" : "You won!"}</h1>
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
