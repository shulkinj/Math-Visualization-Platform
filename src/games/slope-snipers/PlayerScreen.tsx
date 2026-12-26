import { useEffect, useRef, useState } from "react";
import { parseLine, type Direction } from "../../core/math";
import type { PlayerScreenProps } from "../../multiplayer/game";
import type { Action, PlayerView } from "./classic";
import { SIZE } from "./board";
import { EquationBox } from "./EquationBox";
import { FleetPlayer } from "./fleet/FleetPlayer";
import type { AnyAction, AnyPlayerView } from "./index";
import { LockInStory } from "./LockInStory";
import { Replay } from "./Replay";
import { Roster } from "./Roster";
import { SlopePicker } from "./SlopePicker";
import { classicRevealTime, SniperBoard } from "./SniperBoard";
import { Radar, useReveal, WatchAgain } from "./fx";
import { extrasOf, HowToPlay, PlayerBriefing } from "./Tutorial";
import "./styles.css";

type Props = PlayerScreenProps<PlayerView, Action>;

export default function PlayerScreen({ view, me, act, paused }: PlayerScreenProps<AnyPlayerView, AnyAction>) {
  const [help, setHelp] = useState(false);
  const { ruleset, bonus, players, round } = view;
  const extras = extrasOf(view);
  const storms = view.ruleset === "fleet" ? view.stormKinds : [];
  if (view.phase === "brief")
    return (
      <PlayerBriefing
        ruleset={ruleset}
        bonus={bonus}
        storms={storms}
        extras={extras}
        ready={players.some((p) => p.id === me && p.done)}
        waitingFor={players.filter((p) => p.here && !p.done).length}
        paused={paused}
        onReady={() => act({ type: "ready", round })}
      />
    );
  // While the help is open, the game underneath ignores keys and taps.
  const rest = { me, act, paused: paused || help };
  return (
    <div className="ss-wrap">
      {view.ruleset === "fleet" ? <FleetPlayer view={view} {...rest} /> : <ClassicPlayer view={view} {...rest} />}
      <HowToPlay ruleset={ruleset} bonus={bonus} storms={storms} extras={extras} open={help} setOpen={setHelp} />
    </div>
  );
}

function ClassicPlayer(props: Props) {
  // A new round starts fresh: new aim, nothing singled out.
  return <Round key={props.view.round} {...props} />;
}

/** Wait for the student to settle before sending an unlocked choice. */
const SEND_AFTER_MS = 250;

function Round({ view, me, act, paused }: Props) {
  const { round, phase, mine } = view;
  const [focus, setFocus] = useState<string | null>(null);
  const [aim, setAim] = useState<Direction>(() => (mine ? { rise: mine.rise, run: mine.run } : { rise: 1, run: 1 }));
  /** What they've typed for the bonus, or null while they're still aiming. */
  const [typed, setTyped] = useState<string | null>(null);
  const [story, setStory] = useState(false);
  const locked = !!mine?.locked;
  const aiming = phase === "aim" && !!mine && !locked;

  // Keep the teacher's copy up to date, in case time runs out or this page is refreshed.
  const eq = typed === null ? null : parseLine(typed);
  const draft = JSON.stringify({ ...aim, ...(eq && { eq }) });
  const sent = useRef(draft);
  useEffect(() => {
    if (!aiming || paused || sent.current === draft) return;
    const t = setTimeout(() => {
      sent.current = draft;
      act({ type: "aim", round, ...(JSON.parse(draft) as Direction) });
    }, SEND_AFTER_MS);
    return () => clearTimeout(t);
  }, [draft, aiming, paused, act, round]);

  const lock = () => {
    act({ type: "lock", round, ...aim, ...(eq && { eq }) });
    setStory(true);
  };
  const my = view.players.find((p) => p.id === me);
  const revealed = phase !== "aim" && view.shots.length > 0;
  const reveal = useReveal(revealed && !story ? "replay" : null, classicRevealTime(view));
  // The story comes first, even if everyone else is done. Their lines appear after it.
  if (story && my?.base)
    return (
      <LockInStory
        lines={[{ ...aim, typed: typed ?? "", earns: view.bonus }]}
        base={my.base}
        slot={my.slot}
        size={SIZE}
        unit="point"
        onDone={() => setStory(false)}
      />
    );

  const ready = view.players.find((p) => p.id === me)?.done;
  const waitingFor = view.players.filter((p) => p.here && p.base && !p.done).length;

  return (
    <div {...reveal.root}>
      <SniperBoard
        key={reveal.run}
        view={view}
        me={me}
        aim={phase === "aim" && mine ? (locked ? mine : aim) : null}
        focus={focus}
      />
      <aside className={reveal.panel}>
        {!mine ? (
          <p className="ss-big">You're in! You'll get a base when the next round starts.</p>
        ) : phase === "aim" ? (
          locked ? (
            <div className="ss-big" role="status">
              <p>✓ Locked in.</p>
              <Radar crews={view.players.filter((p) => p.here && p.base)} />
              <p className="hint">{waitingFor === 1 ? "1 player is" : `${waitingFor} players are`} still aiming.</p>
            </div>
          ) : typed !== null && my?.base ? (
            <EquationBox
              lines={[{ ...aim, typed }]}
              base={my.base}
              unit="point"
              disabled={paused}
              onType={(_, text) => setTyped(text)}
              onLock={lock}
              onBack={() => setTyped(null)}
            />
          ) : (
            <SlopePicker aim={aim} setAim={setAim} disabled={paused}>
              <button className="primary ss-main" disabled={paused} onClick={lock}>
                Lock in
              </button>
              {view.bonus && (
                <button disabled={paused} onClick={() => setTyped("")}>
                  Write the equation first (+1 point)
                </button>
              )}
              <p className="hint">
                You can use the arrow keys too. If someone else's line hits your target, nobody gets it.
              </p>
            </SlopePicker>
          )
        ) : (
          <>
            <Replay view={view} me={me} focus={focus} setFocus={setFocus} />
            <button
              className="primary ss-main"
              disabled={ready || paused}
              onClick={() => act({ type: "ready", round })}
            >
              {ready ? "Waiting for the others…" : view.round < view.rounds ? "Ready for the next round" : "Finish"}
            </button>
            <WatchAgain reveal={reveal} />
          </>
        )}
        <div className={revealed ? "ss-late" : undefined}>
          <Roster view={view} me={me} />
        </div>
      </aside>
    </div>
  );
}
