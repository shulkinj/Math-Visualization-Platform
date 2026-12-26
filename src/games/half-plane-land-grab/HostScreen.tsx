import { useEffect, useState } from "react";
import { boxAround } from "../../components/board";
import { Ambient, FxStage, play, SoundButton, useFx } from "../../components/fx";
import { Tex, TexText } from "../../components/Tex";
import type { HostScreenProps } from "../../multiplayer/game";
import { AtlasMap, useAtlasCamera, useScene } from "./AtlasMap";
import type { Highlight } from "./debrief";
import { Awards } from "./Final";
import { readClaim } from "./read";
import { Caption, ClaimChips, ContestCard, ShowChips } from "./Reveal";
import type { Choice } from "./rules";
import { NewTwist } from "./Twist";
import { Leaderboard, planesTex, Ready, SeatTag, usePatterns, ZoneBanner } from "./ui";
import { useDirector, useShow } from "./useShow";
import type { HostView } from "./views";
import "./styles.css";

type Props = HostScreenProps<HostView>;
const GLYPHS = ["<", ">", "≤", "≥", "x", "y"];

function nextLabel(v: HostView): string {
  switch (v.phase) {
    case "intro":
      return v.intro!.n < v.intro!.of ? "Next twist" : v.intro!.id === "basics" ? "Start round 1" : "Got it, play";
    case "plan":
      return "Reveal the claims";
    case "resolve":
      return "Skip to the result";
    case "review":
      return v.round < v.rounds ? "Next round" : "Final map";
    default:
      return "Finish";
  }
}

/** The projector. It gets only what everyone in the room may know. */
export default function HostScreen({ view, choose, remaining }: Props) {
  const send = (c: Choice) => choose?.(c);
  const [patterns, togglePatterns] = usePatterns();
  return (
    <FxStage calm={view.calm} className="lg lg-host">
      <Ambient tint={view.round} glyphs={GLYPHS} strength={0.4} />
      <header className="lg-top">
        <strong>
          Round {view.round} of {view.rounds}
        </strong>
        <span className="spacer" />
        <SoundButton />
        <button aria-pressed={patterns} onClick={togglePatterns}>
          Patterns
        </button>
        {choose && (
          <>
            <button aria-pressed={view.calm} onClick={() => send({ type: "calm", on: !view.calm })}>
              Calm mode
            </button>
            <button className="primary lg-next" onClick={() => send({ type: "next" })}>
              {nextLabel(view)}
            </button>
          </>
        )}
      </header>
      {view.phase === "intro" ? (
        <main className="lg-main">
          <NewTwist key={view.intro!.id} intro={view.intro!} />
        </main>
      ) : (
        <Table view={view} remaining={remaining} patterns={patterns} />
      )}
    </FxStage>
  );
}

function Table({ view, remaining, patterns }: Pick<Props, "view" | "remaining"> & { patterns: boolean }) {
  const { calm } = useFx();
  const { phase } = view;
  const camera = useAtlasCamera(view.half);
  const live = useShow(view, remaining, false);
  useDirector(live, camera);
  const finished = phase === "final" || phase === "over";
  // Whoever was picked, until the next phase.
  const now = `${phase} ${view.round}`;
  const [pick, setPick] = useState<{ when: string; seat: number }>();
  const picked = pick?.when === now ? pick.seat : undefined;
  const setPicked = (seat: number | undefined) => setPick(seat === undefined ? undefined : { when: now, seat });
  useEffect(() => {
    camera.release();
    if (phase === "plan" || phase === "final") camera.follow(null, 600);
    if (phase === "plan" && view.zone) play("title");
  }, [phase, view.round, camera]); // oxlint-disable-line react-hooks/exhaustive-deps
  const scene = useScene(view, {
    live,
    patterns,
    calm,
    selected: picked,
    fences: true,
  });
  const settled = live && ["settle", "boom", "done"].includes(live.beat.part);
  const scores = settled ? live.scores : view.groups.map((g) => g[0]);
  const gains = settled ? scores.map((n, g) => n - view.groups[g][0]) : phase === "review" ? view.groups.map((g) => g[1]) : undefined; // prettier-ignore
  const pickedClaim = phase === "review" ? view.claims?.map((c) => readClaim(view, c)).find((c) => c.seat === picked) : undefined; // prettier-ignore
  const look = (h: Highlight) => {
    setPicked(h.seats[0]);
    const near = h.seats.flatMap((s) => (view.roster[s][2] === null ? [] : [[view.roster[s][2]!, view.roster[s][3]!] as const])); // prettier-ignore
    camera.show(boxAround(h.at ? [h.at] : near, 7), 700);
  };
  return (
    <main className="lg-main lg-table">
      <AtlasMap
        scene={scene}
        camera={camera}
        label={`The map, from −${view.half} to ${view.half} both ways`}
        above={phase === "plan" && scene.zone && <ZoneBanner key={view.round} zone={scene.zone} />}
        onTap={([x, y]) => {
          const seat = view.roster.findIndex((r) => r[2] === x && r[3] === y);
          setPicked(seat < 0 || seat === picked ? undefined : seat);
        }}
        overlay={
          <>
            {live && <Caption live={live} />}
            {live && <ShowChips live={live} camera={camera} />}
            {live && <ContestCard view={view} live={live} />}
            {pickedClaim && <ClaimChips claim={pickedClaim} camera={camera} />}
          </>
        }
      />
      <aside className="lg-side">
        {phase === "plan" && (
          <>
            <Ready done={view.done} />
            {view.done[1] - view.done[0] > 0 && <p className="hint">Claims stay secret until everyone is in, or time runs out.</p>}
            {view.nextRound.length > 0 && <p className="hint">Joining next round: {view.nextRound.join(", ")}</p>}
          </>
        )}
        {picked !== undefined && (
          <p className="lg-picked">
            <SeatTag view={view} seat={picked} />
            {pickedClaim ? <Tex>{planesTex(pickedClaim.planes)}</Tex> : null}
          </p>
        )}
        {phase === "review" && <Review view={view} look={look} />}
        {finished ? (
          <>
            {view.full && <p className="lg-full">The map is full! Every point within reach is taken.</p>}
            <Awards view={view} />
          </>
        ) : null}
        {!(phase === "review") && <Leaderboard view={view} scores={scores} gains={gains} show={finished ? 5 : 12} calm={calm} />}
        {phase === "review" && <Leaderboard view={view} scores={scores} gains={gains} show={6} calm={calm} />}
      </aside>
    </main>
  );
} // prettier-ignore

/** What was worth noticing, and one thing to talk about. */
function Review({ view, look }: { view: HostView; look: (h: Highlight) => void }) {
  const { highlights = [], questions = [] } = view;
  const [n, setN] = useState(0);
  return (
    <>
      {questions.length > 0 && (
        <section className="lg-question">
          <h2>Talk about it</h2>
          <p key={n}><TexText>{questions[n % questions.length]}</TexText></p>
          {questions.length > 1 && <button onClick={() => setN(n + 1)}>Another question</button>}
        </section>
      )}
      {highlights.length > 0 && (
        <section className="lg-highlights">
          <h2>This round</h2>
          <ul>
            {highlights.map((h, i) => (
              <li key={i}><button onClick={() => look(h)}><TexText>{h.text}</TexText></button></li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
} // prettier-ignore
