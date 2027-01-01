import { useLayoutEffect, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { SiteFooter } from "../../components/SiteFooter";
import { Thumbnail } from "../../components/thumbnail";
import { hashString } from "../../core/math";
import { bringsBots } from "../../multiplayer/bots";
import { randomId } from "../../multiplayer/protocol";
import { SoloGame } from "../../multiplayer/soloGame";
import { getGameThumbnail } from "../play/gameArt";
import { TopBar } from "../site/TopBar";
import { BACK } from "../site/view";
import { Playing } from "../solo/Playing";
import { useHostStore, type Way } from "./hostStore";
import { BotOptions, GameOptions, RoomOptions } from "./Options";
import { useSetup } from "./useSetup";
import "./gamePage.css";

const WAYS: { key: Way; name: string; text: string; go: string; foot: string }[] = [
  {
    key: "alone",
    name: "On your own",
    text: "You and some bots, on this screen",
    go: "Play",
    foot: "Nothing to join, and nothing is sent anywhere.",
  },
  {
    key: "class",
    name: "With your class",
    text: "Everyone joins with a code",
    go: "Open the room",
    foot: "This screen is the board. Everyone plays on their own device, friends and family too.",
  },
];

/** A game's one page: what it is, who's playing, the options, and one button. */
export function GamePage({ gameId, saved, problem }: { gameId: string; saved: ReactNode; problem: ReactNode }) {
  const { way, setWay, openRoom, busy } = useHostStore();
  const { def, values, bots, range, notes } = useSetup(gameId, way);
  const [solo, setSolo] = useState<SoloGame | null>(null);
  const { title, blurb, genres, topic, estimatedMinutes } = def.meta;
  // Coming from halfway down the list, or back from a game.
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [solo]);

  const play = () => setSolo(new SoloGame({ def, config: values, bots, seed: hashString(randomId(16)) }));
  if (solo)
    return (
      <Playing
        key={solo.id}
        solo={solo}
        title={title}
        again={play}
        leave={() => setSolo(null)}
        ownBots={bringsBots(def)}
      />
    );

  const alone = way === "alone";
  const puzzle = def.meta.solo?.bots === 0;
  const { go, foot } = WAYS.find((w) => w.key === way)!;
  const thumbnail = getGameThumbnail(gameId);
  // Before a room opens there's no telling how many will come, so notes about that can wait.
  const said = notes(alone ? 1 : Infinity);
  return (
    <div className="site-page">
      <TopBar section="play" />
      <main className="game-page">
        <Link to="/play" state={BACK} className="game-back">
          ← Play
        </Link>
        {saved}
        <header className="game-top">
          {thumbnail && (
            <div className="game-picture">
              <Thumbnail thumbnail={thumbnail} replay={0} />
            </div>
          )}
          <div>
            <h1>{title}</h1>
            <p>{blurb}</p>
            <p className="hint">
              {genres.join(", ")} · {topic} · about {estimatedMinutes} min
            </p>
          </div>
        </header>

        <div className="game-ways" role="radiogroup" aria-label="Who's playing">
          {WAYS.map((w) => (
            <label key={w.key}>
              <input type="radio" name="way" checked={way === w.key} onChange={() => setWay(w.key)} />
              <strong>{w.name}</strong>
              <span>{puzzle && w.key === "alone" ? "Just you, on this screen" : w.text}</span>
            </label>
          ))}
        </div>

        <div className="game-options">
          {range[1] > 0 && (
            <section className="mp-panel">
              <h2>The players</h2>
              <BotOptions gameId={gameId} way={way} />
              {!alone && <RoomOptions gameId={gameId} />}
            </section>
          )}
          <section className="mp-panel">
            <h2>The game</h2>
            <GameOptions gameId={gameId} way={way}>
              {said.map((n) => (
                <p key={n} className="hint" role="status">
                  {n}
                </p>
              ))}
            </GameOptions>
          </section>
        </div>

        <div className="game-go">
          {!alone && problem}
          <button className="primary mp-big" onClick={alone ? play : () => void openRoom()} disabled={!alone && busy}>
            {!alone && busy ? "Opening…" : go}
          </button>
          <span className="hint">{foot}</span>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
