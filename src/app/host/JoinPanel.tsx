import { useEffect, useState } from "react";
import type { HostSession } from "../../multiplayer/hostSession";
import { askForPlaces, isLocal, joinUrl, ownPlace, type JoinPlaces } from "../connection";
import { QrCode } from "../../components/QrCode";

const CHECK_MS = 5000;

/** Where students can join right now. It's checked again and again, since the network or the server can change. */
function useJoinPlaces(own: JoinPlaces | null): JoinPlaces | null {
  const [places, setPlaces] = useState<JoinPlaces | null>(null);
  const ask = !own;
  useEffect(() => {
    if (!ask) return;
    let on = true;
    const check = async () => {
      const found = await askForPlaces();
      if (on) setPlaces(found);
    };
    void check();
    const t = setInterval(() => void check(), CHECK_MS);
    return () => {
      on = false;
      clearInterval(t);
    };
  }, [ask]);
  return own ?? places;
}

const PROBLEMS = {
  server: (
    <>
      The game server isn't answering. Start it with <code>npm run relay:local</code>.
    </>
  ),
  network: "This computer isn't on a network. Connect to the same Wi-Fi as your students.",
  "not-built": (
    <>
      The students' pages haven't been built yet. Run <code>npm run build</code>.
    </>
  ),
};

/** The address, code and QR code for the board. Shows no address unless students can use it. */
export function JoinPanel({ session }: { session: HostSession }) {
  const own = ownPlace(session.transport.origins !== null);
  const found = useJoinPlaces(own);
  const [chosen, setChosen] = useState<string | null>(null);
  const places: JoinPlaces | null = session.link === "reconnecting" ? { problem: "server" } : found;

  if (!places) return <section className="mp-join hint">Finding the address for students…</section>;
  if ("problem" in places)
    return (
      <section className="mp-join" role="alert">
        <h2>Students can't join yet</h2>
        <p>{PROBLEMS[places.problem]}</p>
        <p className="hint">The address will appear here by itself.</p>
      </section>
    );

  const { bases, onlyHere } = places;
  const base = chosen && bases.includes(chosen) ? chosen : bases[0];
  // Browsers try https:// first, or search the web, so http:// has to be typed.
  const shown = `${base}#/play`.replace(/^https:\/\//, "");
  return (
    <section className="mp-join">
      <p className="mp-lead">
        Go to <strong>{shown}</strong> and enter
      </p>
      <div className="mp-code" aria-label={`Room code ${[...session.code].join(" ")}`}>
        {session.code}
      </div>
      {onlyHere ? (
        <p className="hint">This only works {isLocal ? "in other tabs of this browser" : "on this computer"}.</p>
      ) : (
        <QrCode text={joinUrl(base, session.code)} />
      )}
      {!own && <p className="hint">Students need to be on the same network as this computer.</p>}
      {import.meta.env.DEV && !own && (
        <p className="hint">
          Students get the last build. After changing the code, run <code>npm run build</code>.
        </p>
      )}
      {bases.length > 1 && (
        <label className="hint">
          Students can't open it? Try another address:{" "}
          <select style={{ width: "auto" }} value={base} onChange={(e) => setChosen(e.target.value)}>
            {bases.map((b) => (
              <option key={b}>{b}</option>
            ))}
          </select>
        </label>
      )}
    </section>
  );
}
