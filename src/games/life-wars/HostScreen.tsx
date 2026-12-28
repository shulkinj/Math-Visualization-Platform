import { useMemo, useState } from "react";
import { Ambient, FxStage, SoundButton, useFx } from "../../components/fx";
import type { HostScreenProps } from "../../multiplayer/game";
import { highlightsOf, type Highlight } from "./debrief";
import { Final } from "./Final";
import { Intro } from "./Intro";
import { PITCH } from "./layout";
import { LifeBoard, type Look } from "./LifeBoard";
import { Progress, Ranks, rowsFor, Scrubber, usePatterns } from "./ui";
import { countsIn, groupIn, useFrames, useLiveGeneration, usePlayback } from "./useRun";
import type { HostView } from "./views";
import "./styles.css";

type Props = HostScreenProps<HostView>;
const GLYPHS = ["2", "3", "8", "+", "?"];

function nextLabel({ phase, round, rounds }: HostView): string {
  switch (phase) {
    case "intro":
      return "Start round 1";
    case "place":
      return "Run the board";
    case "run":
      return "Skip to the end";
    case "review":
      return round < rounds ? "Next round" : "Final scores";
    default:
      return "Finish";
  }
}

/** The projector. It gets only what everyone in the room may know. */
export default function HostScreen({ view, choose, remaining }: Props) {
  const [patterns, togglePatterns] = usePatterns();
  return (
    <FxStage className="lw lw-host">
      <Ambient tint={view.round} glyphs={GLYPHS} strength={0.4} />
      <header className="lw-top">
        <strong>{view.phase === "final" || view.phase === "over" ? "Final scores" : `Round ${view.round} of ${view.rounds}`}</strong>
        <span className="spacer" />
        <SoundButton />
        <button aria-pressed={patterns} onClick={togglePatterns}>Patterns</button>
        {choose && <button className="primary lw-next" onClick={() => choose({ type: "next" })}>{nextLabel(view)}</button>}
      </header>
      {view.phase === "intro" ? (
        <main className="lw-center">
          <Intro view={view} auto />
          <Progress done={view.done} what="ready" />
        </main>
      ) : view.phase === "final" || view.phase === "over" ? (
        <Final view={view} patterns={patterns} />
      ) : (
        <Table key={`${view.round} ${view.phase === "review"}`} view={view} remaining={remaining} patterns={patterns} />
      )}
    </FxStage>
  );
} // prettier-ignore

function Table({ view, remaining, patterns }: Pick<Props, "view" | "remaining"> & { patterns: boolean }) {
  const { calm } = useFx();
  const { phase, generations } = view;
  const frames = useFrames(view);
  const live = useLiveGeneration(view, { remaining, paused: false, calm });
  const playback = usePlayback(generations, generations);
  const [look, setLook] = useState<Look>(null);
  const generation = phase === "place" ? 0 : phase === "review" ? playback.generation : live;
  const counts = useMemo(() => countsIn(view, frames[Math.min(generation, frames.length - 1)]), [view, frames, generation]);
  const totals = view.groups.map(([score]) => score);
  const show = (h: Highlight) => {
    playback.go(h.generation);
    setLook(h.at && { ...h.at, size: 2 * PITCH });
  };
  return (
    <main className="lw-table">
      <div className="lw-stage">
        {phase !== "place" && <p className="lw-count">Generation <strong>{generation}</strong> of {generations}</p>}
        <LifeBoard frames={frames} generation={generation} groupOf={groupIn(view)} zones={view} look={look} patterns={patterns} calm={calm} label={`The board, with ${view.places.filter((p) => p >= 0).length} zones`} />
        {phase === "review" && (
          <div className="lw-under">
            <Scrubber last={generations} playback={playback} />
            {look && <button onClick={() => setLook(null)}>Whole board</button>}
          </div>
        )}
      </div>
      <aside className="lw-side">
        {phase === "place" && (
          <>
            <Progress done={view.done} what="locked in" />
            <p className="hint">Everyone is planting up to {view.cells} cells in secret. The hollow cells are wild: they're alive, but nobody's.</p>
            {view.nextRound.length > 0 && <p className="hint">Joining next round: {view.nextRound.join(", ")}</p>}
            {view.round > 1 && <Ranks title="Scores" rows={rowsFor(view, totals)} show={10} patterns={patterns} />}
          </>
        )}
        {phase === "run" && <Ranks title="Cells right now" rows={rowsFor(view, counts.groups)} show={12} patterns={patterns} />}
        {phase === "review" && (
          <>
            <Review view={view} show={show} />
            <Ranks title="Scores" rows={rowsFor(view, totals, countsIn(view, frames[generations]).groups)} show={6} patterns={patterns} />
          </>
        )}
      </aside>
    </main>
  );
} // prettier-ignore

/** What was worth noticing, and one thing to talk about. */
function Review({ view, show }: { view: HostView; show: (h: Highlight) => void }) {
  const frames = useFrames(view);
  const { highlights, questions } = useMemo(() => highlightsOf(view, frames), [frames]); // oxlint-disable-line react-hooks/exhaustive-deps
  const [n, setN] = useState(view.round - 1);
  return (
    <>
      <section className="lw-question">
        <h2>Talk about it</h2>
        <p>{questions[n % questions.length]}</p>
        <button onClick={() => setN(n + 1)}>Another question</button>
      </section>
      <section className="lw-highlights">
        <h2>This round</h2>
        <ul>
          {highlights.map((h) => (
            <li key={h.text}><button onClick={() => show(h)}>{h.text}</button></li>
          ))}
        </ul>
      </section>
    </>
  );
} // prettier-ignore
