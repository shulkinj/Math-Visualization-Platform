import { useEffect, useReducer, useRef, useState } from "react";
import { FxStage, play, SoundButton } from "../../components/fx";
import { MultiStage3D, type StageViewport } from "../../components/stage3d";
import type { HostScreenProps } from "../../multiplayer/game";
import { PodMixer } from "./audio";
import { Moves, Results } from "./Moves";
import { Seats, usePodViewport } from "./PodStage";
import { lookOf } from "./scene";
import { type CueData, dramaOf, newsOf } from "./reveal";
import type { Choice } from "./rules";
import type { HostView, PodNow } from "./views";
import "./styles.css";

type PodView = HostView["pods"][number];
type Props = HostScreenProps<HostView>;
const numberOf = (viewport: string) => Number(viewport.slice(3));

/** Hooks can't run in a loop, so there's always room for four. */
function useViewports(pods: readonly PodView[], focus: number | null): StageViewport[] {
  const [a, b, c, d] = [0, 1, 2, 3].map((i) => pods[i] ?? pods[0]);
  // Names would cover a small board in the strip, and the words around each panel need some room.
  const look = (p: PodView) => ({ names: focus === null || p.info.id === focus, margin: 0.2 });
  const all = [
    usePodViewport(a.info, a.now, a.last, look(a)),
    usePodViewport(b.info, b.now, b.last, look(b)),
    usePodViewport(c.info, c.now, c.last, look(c)),
    usePodViewport(d.info, d.now, d.last, look(d)),
  ];
  return all.slice(0, pods.length);
}

export default function HostScreen(props: Props) {
  const { view: v, choose } = props;
  const send = (c: Choice) => choose?.(c);
  return (
    <FxStage calm={v.calm} className="bp">
      <div className="bp-top">
        <strong>
          Round {v.level} of {v.levels}
          {v.finals && ": Finals"}
        </strong>
        <span className="spacer" />
        {v.phase === "play" && <button onClick={() => send({ do: "endRound" })}>End round now</button>}
        <button aria-pressed={v.calm} onClick={() => send({ do: "calm", on: !v.calm })}>
          Calm
        </button>
        <SoundButton />
      </div>
      {v.crowns && (
        <div className="bp-break" role="status">
          {v.crowns.finals.length > 0 && <h2>👑 Finals Champion: {v.crowns.finals.join(" and ")}</h2>}
          {v.crowns.season.length > 0 && <h2>👑 Season leader: {v.crowns.season.join(" and ")}</h2>}
        </div>
      )}
      <div className="bp-main">
        <div className="bp-show">
          {v.crowns && v.results && <Results results={v.results} />}
          {v.phase === "break" && <Moves key={`moves${v.level}`} v={v} send={send} />}
          {v.pods.length > 0 && !v.crowns && <Pods key={`pods${v.level}`} {...props} send={send} />}
        </div>
        <Leaderboard v={v} />
      </div>
    </FxStage>
  );
}

function Pods({ view: v, clock, send }: Props & { send: (c: Choice) => void }) {
  // The Finals open on the championship. Esc shows everyone.
  const final = v.pods.find((p) => p.info.championship)?.info.id ?? null;
  const [focus, setFocus] = useState<number | null>(v.pods.length > 1 ? final : null);
  const [over, setOver] = useState<number | null>(null);
  const mixer = useRef(new PodMixer());
  const ids = v.pods.map((p) => p.info.id);
  const chosen = focus !== null && ids.includes(focus) ? focus : null;
  const viewports = useViewports(v.pods, chosen);
  const [, tick] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.("input, select, textarea")) return;
      if (e.key === "Escape") setFocus(null);
      else if (/^[1-4]$/.test(e.key)) setFocus(Number(e.key));
    };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, []);

  const panel = ({ info, now, last }: PodView) => {
    const left = now.endsAt === null || !clock ? null : Math.max(0, Math.ceil((now.endsAt - clock()) / 1000));
    const choosing = now.seats.filter((s) => s.choosing);
    const drama = last && dramaOf(last);
    return (
      <div
        className={`bp-panel ${info.championship ? "bp-final" : ""}`}
        onPointerEnter={() => setOver(info.id)}
        onPointerLeave={() => setOver(null)}
      >
        {drama && <div key={last.turn} className={`bp-flash bp-${drama}`} />}
        <div className="bp-chip">
          <button onClick={() => setFocus(chosen === info.id ? null : info.id)}>
            {info.championship ? "🏆 Championship" : info.name}
          </button>
          {v.phase === "play" && (
            <span>
              {!now.over && <Ring now={now} />}
              {now.over
                ? "Done"
                : `Turn ${now.turn}/${info.cap} · ${choosing.filter((s) => s.locked).length}/${choosing.length} in`}
              {left !== null && ` · ${left}s`}
            </span>
          )}
          {v.phase === "play" && !now.over && (
            <>
              <button onClick={() => send({ do: now.paused ? "resume" : "pause", pod: info.id })}>
                {now.paused ? "Resume" : "Pause"}
              </button>
              <button onClick={() => send({ do: "resolve", pod: info.id })}>Resolve now</button>
            </>
          )}
        </div>
        <div className="bp-foot">
          <Seats pod={info} now={now} />
          {last && (
            <span className="bp-news">
              {newsOf(last, (i) => info.seats[i].name)
                .slice(0, 2)
                .join(" · ")}
            </span>
          )}
        </div>
      </div>
    );
  };
  return (
    <div className="bp-stage">
      <MultiStage3D
        viewports={viewports.map((p, i) => ({ ...p, overlay: panel(v.pods[i]) }))}
        layout={chosen === null ? "grid" : { focus: `pod${chosen}` }}
        calm={v.calm}
        label="Every pod's board"
        onPress={(id) => setFocus(numberOf(id))}
        onCue={(id, name, cue) => {
          const h = mixer.current.hear(name, numberOf(id), chosen ?? over, ids, performance.now());
          if (h) play(h.sound, (cue.data as CueData | undefined)?.wave ?? 0, h);
        }}
      />
    </div>
  );
}

/** One arc for each player with a move to make, solid once they've locked in. */
function Ring({ now }: { now: PodNow }) {
  const seats = now.seats.flatMap((s, slot) => (s.choosing ? [{ slot, locked: s.locked }] : []));
  const part = 100 / Math.max(1, seats.length);
  return (
    <svg className="bp-ring" viewBox="-10 -10 20 20" aria-hidden="true">
      {seats.map(({ slot, locked }, i) => (
        <circle
          key={slot}
          r={7}
          fill="none"
          pathLength={100}
          stroke={lookOf(slot).edge}
          strokeWidth={locked ? 5 : 1.5}
          strokeDasharray={`${part - 5} ${105 - part}`}
          strokeDashoffset={-i * part}
        />
      ))}
    </svg>
  );
}

function Leaderboard({ v }: { v: HostView }) {
  const moving = v.phase === "break";
  const nameOf = (id: number | null) => v.pods.find((p) => p.info.id === id)?.info.name ?? "Watching";
  return (
    <aside className="bp-side">
      <ol className="bp-seats">
        {v.board.map((r) => (
          <li key={r.id}>
            {r.rank}. {r.name} <strong>{r.total}</strong>{" "}
            {r.gained !== 0 && <span>{r.gained > 0 ? `▲${r.gained}` : `▼${-r.gained}`}</span>}{" "}
            <span className="hint">
              {nameOf(r.pod)}
              {moving && r.moved === "up" && " ↑"}
              {moving && r.moved === "down" && " ↓"}
            </span>
          </li>
        ))}
      </ol>
    </aside>
  );
}
