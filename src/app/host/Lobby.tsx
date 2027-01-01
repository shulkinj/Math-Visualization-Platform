import { use, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { Controls } from "../../components/Controls";
import { hashString } from "../../core/math";
import { maxPodSize } from "../../multiplayer/game";
import { TEAM_NAMES, type HostSession } from "../../multiplayer/hostSession";
import { splitIntoPods } from "../../multiplayer/pods";
import { getGameMeta, loadGame } from "../../multiplayer/registry";
import { randomId } from "../../multiplayer/protocol";
import { SoloGame } from "../../multiplayer/soloGame";
import { SiteFooter } from "../../components/SiteFooter";
import { Playing } from "../solo/Playing";
import { useSession } from "../useSession";
import { useHostStore } from "./hostStore";
import { JoinPanel } from "./JoinPanel";
import { Players } from "./Players";
import { setupOf } from "./practice";
import { useKeepAwake } from "./useKeepAwake";

/** A game's options and the name setting. */
function Options({ gameId, notes, joined }: { gameId: string; notes?: boolean; joined?: boolean }) {
  const def = use(loadGame(gameId));
  const { configs, setConfig, nameMode, setNameMode, teams, setTeams } = useHostStore();
  const { schema, values, botSchema, practicing, bots, level } = setupOf(def, configs[gameId], joined);
  // Before the room opens there's no telling how many will come, so notes about that can wait.
  const steps = def.timeline?.(values as never) ?? [];
  const list = notes ? (def.setupNotes?.(values as never, Infinity) ?? []) : [];
  return (
    <>
      <Controls
        schema={{ ...schema, ...botSchema }}
        values={botSchema.practice ? { ...values, practice: practicing, bots, botLevel: level } : values}
        onChange={(key, value) => setConfig(gameId, key, value)}
        isLocked={() => false}
        problemWith={(key, option) => def.problemWith?.(key, option, values as never) ?? null}
      />
      {steps.length > 0 && (
        <ol className="mp-timeline" aria-label="What each round will have">
          {steps.map((s) => (
            <li key={s.label}>
              <strong>{s.label}</strong>
              {s.chips.map((c) => (
                <span key={c.text} className={c.fresh ? "mp-fresh" : ""}>
                  {c.fresh && "+ "}
                  {c.text}
                </span>
              ))}
            </li>
          ))}
        </ol>
      )}
      {list.map((n) => (
        <p key={n} className="hint" role="status">
          {n}
        </p>
      ))}
      {def.meta.supportsTeams && (
        <label className="control">
          <div className="control-label">Teams</div>
          <select value={teams} onChange={(e) => setTeams(Number(e.target.value))}>
            <option value={0}>No teams</option>
            {TEAM_NAMES.slice(1).map((_, i) => (
              <option key={i} value={i + 2}>
                {i + 2} teams
              </option>
            ))}
          </select>
        </label>
      )}
      {!practicing && (
        <label className="control">
          <div className="control-label">Student names</div>
          <select value={nameMode} onChange={(e) => setNameMode(e.target.value === "custom" ? "custom" : "generated")}>
            <option value="generated">Pick from made-up names</option>
            <option value="custom">Type their own</option>
          </select>
        </label>
      )}
    </>
  );
}

/** Before a room is open: options, then "Open lobby". */
export function SetUp({ gameId, top }: { gameId: string; top: ReactNode }) {
  const meta = getGameMeta(gameId)!;
  const def = use(loadGame(gameId));
  const { openRoom, busy, configs } = useHostStore();
  const { solo, play, leave, ownBots } = usePractice(gameId);
  if (solo)
    return <Playing key={solo.id} solo={solo} title={meta.title} again={play} leave={leave} practice={ownBots} />;
  const alone = setupOf(def, configs[gameId]).practicing;
  return (
    <div className="mp-page">
      {top}
      <h1>{meta.title}</h1>
      <p className="mp-lead">{meta.blurb}</p>
      <div className="mp-panel" style={{ maxWidth: 440 }}>
        <Options gameId={gameId} notes />
        {alone ? (
          <button className="primary mp-big" onClick={play}>
            Play
          </button>
        ) : (
          <button className="primary mp-big" onClick={() => void openRoom()} disabled={busy}>
            {busy ? "Opening…" : "Open lobby"}
          </button>
        )}
      </div>
      <p>
        <Link to="/play">All games</Link>
      </p>
      <SiteFooter />
    </div>
  );
}

/** A game played in this tab, by the teacher in a student's place. Bots fill the other seats. */
function usePractice(gameId: string) {
  const def = use(loadGame(gameId));
  const { configs, teams } = useHostStore();
  const [solo, setSolo] = useState<SoloGame | null>(null);
  const play = () => {
    const { values, bots, level } = setupOf(def, configs[gameId]);
    // Nobody is there to press the teacher's buttons.
    const config = "autoAdvance" in values ? { ...values, autoAdvance: true } : values;
    const teamId = def.meta.supportsTeams && teams > 0 ? TEAM_NAMES[0] : undefined;
    setSolo(new SoloGame({ def, config, bots, level, seed: hashString(randomId(16)), teamId }));
  };
  return { solo, play, leave: () => setSolo(null), ownBots: !def.meta.solo };
}

/** The room is open: the code for the board, and who has joined. */
export function Lobby({ session, gameId }: { session: HostSession; gameId: string }) {
  useSession(session);
  useKeepAwake();
  const def = use(loadGame(gameId));
  const { configs, clear, teams } = useHostStore();
  const { solo, play, leave, ownBots } = usePractice(gameId);
  const { named } = session;
  const naming = session.players.size - named.length;
  const { minPlayers } = def.meta;
  // Once a student has joined, it's a class game. A game's own bots then play along.
  const joined = session.players.size > 0;
  const { values: config, practicing: alone, bots } = setupOf(def, configs[gameId], joined);
  const pods = splitIntoPods(named, maxPodSize(def, config)).map((p) => p.length);
  if (solo)
    return <Playing key={solo.id} solo={solo} title={def.meta.title} again={play} leave={leave} practice={ownBots} />;

  return (
    <div className="mp-lobby">
      {alone ? (
        <section className="mp-join">
          <h2>{bots > 0 || ownBots ? "Practicing with bots" : "Trying it yourself"}</h2>
          <p>You'll play as a student, right here. There's nothing to join.</p>
          <button className="primary mp-big" onClick={play}>
            Play
          </button>
        </section>
      ) : (
        <JoinPanel session={session} />
      )}

      <section className="mp-side">
        <h1>{def.meta.title}</h1>
        {!alone && session.link === "reconnecting" && <p className="mp-banner bad">Connection lost. Trying again…</p>}
        {!alone && (
          <>
            <h2 aria-live="polite">
              {named.length} {named.length === 1 ? "student" : "students"}
              {naming > 0 && <span className="hint"> · {naming} choosing a name</span>}
            </h2>
            <Players session={session} />
            <button
              className="primary mp-big"
              disabled={!session.canStart(def)}
              onClick={() => session.start(def, configs[gameId] ?? {}, teams)}
            >
              Start
            </button>
            {(def.setupNotes?.(config as never, named.length) ?? []).map((n) => (
              <p key={n} className="hint" role="status">
                {n}
              </p>
            ))}
            <p className="hint">
              {named.length < minPlayers
                ? `Needs at least ${minPlayers} ${minPlayers === 1 ? "student" : "students"}.`
                : pods.length === 1
                  ? "Everyone plays on one board."
                  : `${pods.length} boards with ${[...new Set(pods)].join(" or ")} students each.`}
            </p>
            <label className="row mp-check">
              <input type="checkbox" checked={session.locked} onChange={(e) => session.setLocked(e.target.checked)} />
              Lock the room (no new students)
            </label>
          </>
        )}
        <details open={alone}>
          <summary>Options</summary>
          <Options gameId={gameId} joined={joined} />
        </details>
        <div className="row">
          <Link to="/host">Choose another game</Link>
          <button onClick={() => (session.closeRoom(), clear())}>Close room</button>
        </div>
      </section>
    </div>
  );
}
