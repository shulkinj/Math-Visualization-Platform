import { use, useState } from "react";
import { Link } from "react-router";
import { Controls } from "../../components/Controls";
import { resolveParams } from "../../core/params";
import type { ParamSchema } from "../../core/types";
import { maxPodSize } from "../../multiplayer/game";
import { TEAM_NAMES, type HostSession } from "../../multiplayer/hostSession";
import { splitIntoPods } from "../../multiplayer/pods";
import { getGameMeta, loadGame } from "../../multiplayer/registry";
import { joinBases, joinUrl } from "../connection";
import { QrCode } from "../QrCode";
import { useSession } from "../useSession";
import { useHostStore } from "./hostStore";
import { Players } from "./Players";
import { useKeepAwake } from "./useKeepAwake";

/** A game's options and the name setting. */
function Options({ gameId, notes }: { gameId: string; notes?: boolean }) {
  const def = use(loadGame(gameId));
  const { configs, setConfig, nameMode, setNameMode, teams, setTeams } = useHostStore();
  const values = resolveParams(def.config, configs[gameId]) as Record<string, unknown>;
  const shown = Object.entries(def.config as ParamSchema).filter(([key]) => !def.hidesOption?.(key, values as never));
  // Before the room opens there's no telling how many will come, so notes about that can wait.
  const list = notes ? (def.setupNotes?.(values as never, Infinity) ?? []) : [];
  return (
    <>
      <Controls
        schema={Object.fromEntries(shown)}
        values={values}
        onChange={(key, value) => setConfig(gameId, key, value)}
        isLocked={() => false}
      />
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
      <label className="control">
        <div className="control-label">Student names</div>
        <select value={nameMode} onChange={(e) => setNameMode(e.target.value === "custom" ? "custom" : "generated")}>
          <option value="generated">Pick from made-up names</option>
          <option value="custom">Type their own</option>
        </select>
      </label>
    </>
  );
}

/** Before a room is open: options, then "Open lobby". */
export function SetUp({ gameId }: { gameId: string }) {
  const meta = getGameMeta(gameId)!;
  const { openRoom, busy } = useHostStore();
  return (
    <>
      <h1>{meta.title}</h1>
      <p className="mp-lead">{meta.blurb}</p>
      <div className="mp-panel" style={{ maxWidth: 440 }}>
        <Options gameId={gameId} notes />
        <button className="primary mp-big" onClick={() => void openRoom()} disabled={busy}>
          {busy ? "Opening…" : "Open lobby"}
        </button>
      </div>
      <p>
        <Link to="/host">Choose another game</Link>
      </p>
    </>
  );
}

/** The room is open: the code for the board, and who has joined. */
export function Lobby({ session, gameId }: { session: HostSession; gameId: string }) {
  useSession(session);
  useKeepAwake();
  const def = use(loadGame(gameId));
  const { configs, clear, teams } = useHostStore();
  const bases = joinBases(session.transport.origins);
  const [base, setBase] = useState(bases[0]);
  const { named } = session;
  const naming = session.players.size - named.length;
  const { minPlayers } = def.meta;
  const config = resolveParams(def.config, configs[gameId]) as Record<string, unknown>;
  const pods = splitIntoPods(named, maxPodSize(def, config)).map((p) => p.length);
  const short = base.replace(/^https?:\/\//, "").replace(/\/$/, "");

  return (
    <div className="mp-lobby">
      <section className="mp-join">
        <p className="mp-lead">
          Go to <strong>{short}/#/play</strong> and enter
        </p>
        <div className="mp-code" aria-label={`Room code ${[...session.code].join(" ")}`}>
          {session.code}
        </div>
        <QrCode text={joinUrl(base, session.code)} />
        {bases.length > 1 && (
          <label className="hint">
            Students can't open it? Try another address:{" "}
            <select style={{ width: "auto" }} value={base} onChange={(e) => setBase(e.target.value)}>
              {bases.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </select>
          </label>
        )}
      </section>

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
        <details>
          <summary>Options</summary>
          <Options gameId={gameId} />
        </details>
        <div className="row">
          <Link to="/host">Choose another game</Link>
          <button onClick={() => (session.closeRoom(), clear())}>Close room</button>
        </div>
      </section>
    </div>
  );
}
