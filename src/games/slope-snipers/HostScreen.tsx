import { useState } from "react";
import type { HostScreenProps } from "../../multiplayer/game";
import { SKIP_BRIEFING } from "./bonus";
import type { HostView } from "./classic";
import { FleetHost } from "./fleet/FleetHost";
import type { AnyHostView } from "./index";
import { Replay } from "./Replay";
import { Roster } from "./Roster";
import { classicRevealTime, SniperBoard } from "./SniperBoard";
import { Radar, useReveal, WatchAgain } from "./fx";
import { extrasOf, HostBriefing } from "./Tutorial";
import "./styles.css";

/** The projector. While students aim it shows who has locked in, never where they are aiming. */
export default function HostScreen({ view, choose }: HostScreenProps<AnyHostView>) {
  if (view.phase === "brief") {
    const crews = view.players.filter((p) => p.here);
    return (
      <HostBriefing
        ruleset={view.ruleset}
        bonus={view.bonus}
        storms={view.ruleset === "fleet" ? view.stormKinds : []}
        extras={extrasOf(view)}
        ready={crews.filter((p) => p.done).length}
        total={crews.length}
        onSkip={choose && (() => choose(SKIP_BRIEFING))}
      />
    );
  }
  return view.ruleset === "fleet" ? <FleetHost view={view} choose={choose} /> : <Round key={view.round} view={view} />;
}

function Round({ view }: HostScreenProps<HostView>) {
  const [focus, setFocus] = useState<string | null>(null);
  const revealed = view.shots.length > 0;
  const reveal = useReveal(revealed ? "replay" : null, classicRevealTime(view));
  return (
    <div {...reveal.root}>
      <SniperBoard key={reveal.run} view={view} focus={focus} />
      <aside className={reveal.panel}>
        {!revealed && <Radar crews={view.players.filter((p) => p.here && p.base)} />}
        {view.shots.length > 0 && <Replay view={view} focus={focus} setFocus={setFocus} />}
        <h2>{view.shots.length > 0 ? "Points so far" : "Aiming"}</h2>
        <div className={revealed ? "ss-late" : undefined}>
          <Roster view={view} />
        </div>
        {revealed && <WatchAgain reveal={reveal} />}
      </aside>
    </div>
  );
}
