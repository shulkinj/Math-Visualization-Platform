import { useState } from "react";
import type { HostScreenProps } from "../../../multiplayer/game";
import { Radar, useReveal, WatchAgain } from "../fx";
import { Bases, FleetBoard, revealTime } from "./FleetBoard";
import type { HostView } from "./game";
import { Claims, Coins, PublicLines, TreasureCard } from "./lists";
import { STORM_TEXT, stormTitle, vaultsHit } from "./text";
import { stormAt } from "./events";
import { StormCard } from "./tools";

/** The projector. It is only ever sent what the whole class may know: no vaults until the end, and no scans. */
export function FleetHost(props: HostScreenProps<HostView>) {
  return <Volley key={props.view.round} {...props} />;
}

function Volley({ view, choose }: HostScreenProps<HostView>) {
  const [focus, setFocus] = useState<string | null>(null);
  const step = view.phase === "report" || view.phase === "reveal" ? view.phase : null;
  const reveal = useReveal(step, revealTime(view));
  return (
    <div {...reveal.root}>
      <FleetBoard key={reveal.run} view={view} focus={focus}>
        <Bases view={view} />
      </FleetBoard>
      <aside className={reveal.panel}>
        {view.phase === "plan" && <StormCard view={view} />}
        {view.phase === "plan" && <TreasureCard view={view} />}
        {choose && view.nextStorm !== undefined && !step && <StormControls view={view} choose={choose} />}
        {(view.phase === "hide" || view.phase === "plan") && (
          <Radar crews={view.players.filter((p) => p.here && p.base)} />
        )}
        <h2>{view.phase === "reveal" || view.phase === "over" ? "Final coins, and where the vaults were" : "Coins"}</h2>
        <div className={step ? "ss-late" : undefined}>
          {view.phase === "report" && <Claims view={view} />}
          <Coins view={view} />
          <Ticker view={view} />
        </div>
        {view.phase === "report" && (
          <>
            <h2>This volley's lines</h2>
            <PublicLines view={view} focus={focus} setFocus={setFocus} />
          </>
        )}
        {step && <WatchAgain reveal={reveal} />}
      </aside>
    </div>
  );
}

/** For the teacher: start a storm now, or line one up for the next volley. */
function StormControls({ view, choose }: { view: HostView; choose: (choice: unknown) => void }) {
  const now = view.phase === "plan" && !stormAt(view.storms, view.round) && view.players.every((p) => !p.done);
  if (view.phase !== "plan" || (!now && view.round >= view.rounds)) return null;
  return (
    <section aria-label="Start a storm">
      <h2>{now ? "Start a storm" : "Storm for the next volley"}</h2>
      <div className="ss-pick">
        {view.stormKinds.map((k) => (
          <button
            key={k}
            aria-pressed={view.nextStorm === k}
            onClick={() => choose({ storm: view.nextStorm === k ? null : k })}
          >
            {STORM_TEXT[k].name}
          </button>
        ))}
      </div>
    </section>
  );
}

/** What has happened so far, newest first. Built from public facts only. */
function Ticker({ view }: { view: HostView }) {
  const news: string[] = [];
  const finished = view.phase === "plan" ? view.round - 1 : view.round;
  for (let v = view.round; v >= 1; v--) {
    for (const p of view.players)
      if (p.base && p.since === v && v > 1) news.push(`Volley ${v}: ${p.name} is in with two new hiding places.`);
    if (v > finished) continue;
    const b = view.bulletins.find((x) => x[0] === v);
    const claims = view.claims.filter((c) => c[0] === v);
    const sunk = claims.filter((c) => c[5]).length;
    const treasure = [
      claims.length > sunk &&
        `${claims.length - sunk} treasure ${claims.length - sunk === 1 ? "chest" : "chests"} taken`,
      sunk > 0 && `${sunk} sank`,
    ].filter(Boolean);
    const extra = b
      ? [
          b[1] && `${b[1]} ${b[1] === 1 ? "vault" : "vaults"} moved`,
          b[2] && `${b[2]} absorbed by shields`,
          b[3] && `${b[3]} reflected by shields`,
        ].filter(Boolean)
      : [];
    const shots = view.scorch.flatMap((s) => s.shots.filter((x) => x[0] === v));
    const hits = shots.reduce((n, x) => n + x[3], 0);
    news.push(
      `Volley ${v}: ${shots.length} ${shots.length === 1 ? "line" : "lines"} fired, ${[vaultsHit(hits), ...treasure, ...extra].join(", ")}.`,
    );
    const storm = stormAt(view.storms, v);
    if (storm) news.push(`Volley ${v}: ${stormTitle(storm)}.`);
  }
  if (!news.length) return null;
  const [latest, older] = [news.slice(0, 3), news.slice(3)];
  return (
    <>
      <h2>News</h2>
      <ul className="ss-ticker">
        {latest.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
      {older.length > 0 && (
        <details>
          <summary>Earlier news</summary>
          <ul className="ss-ticker">
            {older.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
