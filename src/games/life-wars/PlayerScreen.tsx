import { useMemo, useState } from "react";
import { Ambient, Badge, FxStage, SoundButton, useFx } from "../../components/fx";
import { ZONE } from "../../core/life";
import type { PlayerScreenProps } from "../../multiplayer/game";
import { storiesOf, type Story } from "./debrief";
import { Awards, MyFinal } from "./Final";
import { Intro } from "./Intro";
import { cornerOf, PITCH } from "./layout";
import { LifeBoard } from "./LifeBoard";
import { Placer } from "./Placer";
import type { Action } from "./rules";
import { plural, Progress, Ranks, rowsFor, Scrubber, usePatterns } from "./ui";
import { countsIn, groupIn, useFrames, useLiveGeneration, usePlayback } from "./useRun";
import type { PlayerView } from "./views";
import "./styles.css";

type Props = PlayerScreenProps<PlayerView, Action>;

export default function PlayerScreen({ view, act, paused }: Props) {
  const [patterns, togglePatterns] = usePatterns();
  const [score, team] = view.groups[view.group];
  const { phase, round } = view;
  return (
    <FxStage className="lw lw-player">
      <Ambient tint={round} count={8} glyphs={["2", "3", "8"]} strength={0.4} />
      <header className="lw-top">
        <Badge seat={view.seat} group={view.group} />
        <strong>{plural(score, "point")}</strong>
        {team && <span className="tag">{team}</span>}
        <span className="hint">Round {round} of {view.rounds}</span>
        <span className="spacer" />
        <button aria-pressed={patterns} onClick={togglePatterns}>Patterns</button>
        <SoundButton />
      </header>
      {phase === "intro" ? (
        <main className="lw-center">
          <Intro view={view}>
            {(last) => (
              <button className={last ? "primary lw-big" : ""} disabled={!!view.ready} onClick={() => act({ type: "ready", phase })}>
                {view.ready ? "Waiting for the others…" : last ? "I'm ready" : "Skip"}
              </button>
            )}
          </Intro>
          <Progress done={view.done} what="ready" />
        </main>
      ) : phase === "place" && view.playing ? (
        <main className="lw-main">
          <Stage view={view} act={act} paused={paused} patterns={patterns} />
        </main>
      ) : phase === "final" || phase === "over" ? (
        <main className="lw-center">
          <MyFinal view={view} />
          <Ready view={view} act={act} say="Finish" />
          <div className="lw-final">
            <Ranks title="Final scores" rows={rowsFor(view, view.groups.map(([n]) => n))} show={8} mine={view.group} patterns={patterns} />
            <Awards view={view} mine={view.seat} />
          </div>
        </main>
      ) : (
        <Watch key={`${round} ${phase === "review"}`} view={view} act={act} paused={paused} patterns={patterns} />
      )}
    </FxStage>
  );
} // prettier-ignore

type Inside = Pick<Props, "view" | "act" | "paused"> & { patterns: boolean };

function Stage(props: Inside) {
  const { calm } = useFx();
  return <Placer key={props.view.round} {...props} calm={calm} />;
}

/** Shown only when it's up to the players to move on. */
function Ready({ view, act, say }: { view: PlayerView; act: Props["act"]; say: string }) {
  if (view.ready === null) return null;
  return (
    <div className="lw-readiness">
      <button className="primary lw-big" disabled={view.ready} onClick={() => act({ type: "ready", phase: view.phase })}>
        {view.ready ? "Waiting for the others…" : say}
      </button>
      <Progress done={view.done} what="ready" />
    </div>
  );
} // prettier-ignore

/** A square this many cells across shows your zone and the nearest part of each neighbor's. */
const NEAR = 2 * PITCH;

function Watch({ view, act, paused, patterns }: Inside) {
  const { calm } = useFx();
  const { phase, generations, places, seat } = view;
  const frames = useFrames(view);
  const live = useLiveGeneration(view, { paused, calm });
  const playback = usePlayback(generations, generations);
  const place = places.indexOf(seat);
  const [near, setNear] = useState(place >= 0);
  const generation = phase === "place" ? 0 : phase === "review" ? playback.generation : live;
  const counts = useMemo(() => countsIn(view, frames[Math.min(generation, frames.length - 1)]), [view, frames, generation]);
  const story = useMemo(() => (place >= 0 && phase === "review" ? storiesOf(view, frames)[place] : null), [frames, place, phase]); // oxlint-disable-line react-hooks/exhaustive-deps
  const corner = place >= 0 ? cornerOf(view, place) : null;
  const look = near && corner ? { x: corner.x + ZONE / 2, y: corner.y + ZONE / 2, size: NEAR } : null;
  const totals = view.groups.map(([score]) => score);
  return (
    <main className="lw-table">
      <div className="lw-stage">
        <div className="lw-over">
          {phase !== "place" && <p className="lw-count">Generation <strong>{generation}</strong> of {generations}</p>}
          {corner && (
            <div role="group" aria-label="Show">
              <button aria-pressed={near} onClick={() => setNear(true)}>My zone</button>
              <button aria-pressed={!near} onClick={() => setNear(false)}>Whole board</button>
            </div>
          )}
        </div>
        <LifeBoard frames={frames} generation={generation} groupOf={groupIn(view)} zones={{ ...view, mine: seat }} look={look} patterns={patterns} calm={calm} label={near ? "Your zone and what's around it" : "The whole board"} />
        {phase === "review" && <div className="lw-under"><Scrubber last={generations} playback={playback} /></div>}
      </div>
      <aside className="lw-side">
        {!view.playing && <p className="lw-say">You're in! You get a zone when the next round starts.</p>}
        {phase === "run" && place >= 0 && <p className="lw-now" aria-hidden="true"><strong>{counts.places[place]}</strong> {counts.places[place] === 1 ? "cell is" : "cells are"} yours right now</p>}
        {story && <MyRun story={story} />}
        {phase === "review" && <Ready view={view} act={act} say={view.round < view.rounds ? "Ready for the next round" : "See the final scores"} />}
        {phase === "run" ? (
          <Ranks title="Cells right now" rows={rowsFor(view, counts.groups)} show={5} mine={view.group} patterns={patterns} />
        ) : (
          <Ranks title="Scores" rows={rowsFor(view, totals, phase === "review" ? countsIn(view, frames[generations]).groups : undefined)} show={5} mine={view.group} patterns={patterns} />
        )}
      </aside>
    </main>
  );
} // prettier-ignore

function MyRun({ story: { start, end, most, mostAt, away } }: { story: Story }) {
  return (
    <section className="lw-mine">
      <h2>Your cells</h2>
      <p>
        You planted {start} and ended with <strong>{end}</strong>.
      </p>
      {most > end && most > start && (
        <p>
          You had the most, {most}, at generation {mostAt}. Drag the slider to see what happened next.
        </p>
      )}
      {away > 0 && <p>{plural(away, "cell")} of yours {away === 1 ? "was" : "were"} born in other colors' zones.</p>}
      {end === 0 && <p>It happens a lot. Next time, test a few ideas and look for one that settles down.</p>}
    </section>
  );
} // prettier-ignore
