import { useEffect } from "react";
import { Ambient, FxStage, SoundButton, useFx } from "../../components/fx";
import type { PlayerScreenProps } from "../../multiplayer/game";
import { AtlasMap, useAtlasCamera, useScene } from "./AtlasMap";
import { AWARDS, myAwards } from "./Final";
import { Planner } from "./Planner";
import { Caption, ContestCard, ShowChips, useOutcome, type Outcome } from "./Reveal";
import type { Action } from "./rules";
import { TwistCard } from "./Twist";
import { Badge, hasTeams, Leaderboard, plural, usePatterns, ZoneBanner } from "./ui";
import { useDirector, useShow } from "./useShow";
import type { PlayerView } from "./views";
import "./styles.css";

type Props = PlayerScreenProps<PlayerView, Action>;

export default function PlayerScreen(props: Props) {
  const { view } = props;
  const [patterns, togglePatterns] = usePatterns();
  const [score, , , team] = view.groups[view.group];
  return (
    <FxStage calm={view.calm} className="lg lg-player">
      <Ambient tint={view.round} count={8} glyphs={["<", ">", "≤", "≥", "x", "y"]} strength={0.4} />
      <header className="lg-top">
        <Badge seat={view.seat} group={view.group} />
        <strong>{score} land</strong>
        {team && <span className="tag">{team}</span>}
        <span className="hint">
          Round {view.round} of {view.rounds}
        </span>
        <span className="spacer" />
        <button aria-pressed={patterns} onClick={togglePatterns}>
          Patterns
        </button>
        <SoundButton />
      </header>
      {view.phase === "intro" ? (
        <main className="lg-main">
          <TwistCard key={view.intro!.id} intro={view.intro!} />
        </main>
      ) : (
        <Play {...props} patterns={patterns} />
      )}
    </FxStage>
  );
}

function Play({ view, act, paused, patterns }: Props & { patterns: boolean }) {
  const { calm } = useFx();
  const { phase, group } = view;
  const reach = view.groups[group][2];
  const [, , x, y] = view.roster[view.seat];
  const home = x === null || y === null ? null : ([x, y] as const);
  const camera = useAtlasCamera(view.half, home, reach);
  const live = useShow(view, undefined, paused);
  useDirector(live, camera);
  const outcome = useOutcome(view, live);
  useEffect(() => {
    camera.release();
    if (phase === "final") camera.follow(null, 600);
  }, [phase, view.round, camera]);
  const scene = useScene(view, { me: group, live, patterns, calm, selected: view.seat, heat: view.heat, fences: true }); // prettier-ignore

  if (phase === "plan" && view.playing)
    return (
      <main className="lg-main">
        <Planner key={view.round} view={view} scene={scene} camera={camera} act={act} paused={paused} />
      </main>
    );
  const settled = live && ["settle", "boom", "done"].includes(live.beat.part);
  const scores = settled ? live.scores : view.groups.map((g) => g[0]);
  const gains = settled ? scores.map((n, g) => n - view.groups[g][0]) : phase === "review" ? view.groups.map((g) => g[1]) : undefined; // prettier-ignore
  return (
    <main className="lg-main lg-table">
      <AtlasMap
        scene={scene}
        camera={camera}
        home={home}
        label="The map"
        above={phase === "plan" && scene.zone && <ZoneBanner zone={scene.zone} />}
        overlay={
          <>
            {live && <Caption live={live} />}
            {live && <ShowChips live={live} camera={camera} />}
            {live && <ContestCard view={view} live={live} />}
          </>
        }
      />
      <aside className="lg-side">
        {!view.playing && (phase === "plan" || phase === "resolve" || phase === "review") && (
          <p className="lg-picked">You're in! You get your land when the next round starts.</p>
        )}
        {(settled || phase === "review") && view.playing && <MyRound outcome={outcome} gain={view.groups[group][1]} review={phase === "review"} />}
        {phase === "review" && <p className="hint">Look at the map. The next round starts soon.</p>}
        {(phase === "final" || phase === "over") && <MyEnd view={view} />}
        <Leaderboard view={view} scores={scores} gains={gains} show={5} me={group} calm={calm} />
      </aside>
    </main>
  );
} // prettier-ignore

function MyRound({ outcome: o, gain, review }: { outcome: Outcome | null; gain: number; review: boolean }) {
  if (!o) return review ? <p className="lg-count">{gain ? `Your land grew by ${gain}.` : "No new land this round."}</p> : null;
  return (
    <section className="lg-mine">
      <h2>Your claim</h2>
      <p className="lg-count">{o.won ? <>Won <strong>{o.won}</strong> of {plural(o.claimed, "point")}, worth <strong>{o.worth}</strong></> : "No new points this time"}</p>
      {o.contested > 0 && <p>Your tighter fence won {plural(o.contested, "contested point")}.</p>}
      {o.lost > 0 && <p>{plural(o.lost, "point")} went to a tighter fence, or stayed free in a tie. Try a smaller claim there.</p>}
      {o.flooded > 0 && <p>{plural(o.flooded, "point")} in your claim {o.flooded === 1 ? "was" : "were"} flooded.</p>}
      {o.boom > 0 && <p>Booms added {o.boom}.</p>}
    </section>
  );
} // prettier-ignore

function MyEnd({ view }: { view: PlayerView }) {
  const mine = myAwards(view);
  return (
    <section className="lg-mine">
      {view.full && <p>The map is full! Every point within reach is taken.</p>}
      <h2>{hasTeams(view) ? "Your team's land" : "Your land"}: {view.groups[view.group][0]}</h2>
      {mine.map(({ award, team }) => (
        <p key={`${award.id}-${team}`} className="lg-my-award">
          <span aria-hidden="true">{AWARDS[award.id].icon}</span> {team ? "Your team: " : ""}<strong>{AWARDS[award.id].title}</strong> <span className="hint">{AWARDS[award.id].why(award.value)}</span>
        </p>
      ))}
    </section>
  );
} // prettier-ignore
