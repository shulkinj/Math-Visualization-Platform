import { useEffect } from "react";
import { FxStage, play, SoundButton } from "../../components/fx";
import { MultiStage3D } from "../../components/stage3d";
import type { PlayerScreenProps } from "../../multiplayer/game";
import { PodMixer } from "./audio";
import type { Direction, Move } from "./board";
import { Seats, useHighlights, usePodViewport } from "./PodStage";
import { type CueData, newsOf } from "./reveal";
import type { Action } from "./rules";
import type { PlayerView, PodInfo, PodNow } from "./views";
import "./styles.css";

type Props = PlayerScreenProps<PlayerView, Action>;
const KEYS: Record<string, Move> = {
  ArrowUp: "north", ArrowDown: "south", ArrowLeft: "west", ArrowRight: "east",
  w: "north", s: "south", a: "west", d: "east", " ": "wait",
}; // prettier-ignore
const ARROWS: [Direction, string][] = [["north", "↑"], ["west", "←"], ["east", "→"], ["south", "↓"]]; // prettier-ignore
const mixer = new PodMixer();

export default function PlayerScreen(props: Props) {
  const { view: v } = props;
  const { pod, now } = v;
  return (
    <FxStage calm={v.calm} className="bp">
      <div className="bp-top">
        <strong>
          Round {v.level} of {v.levels}
          {v.finals && ": Finals"}
        </strong>
        <span>
          {v.me.total} points · {v.me.rank} of {v.me.of}
        </span>
        <span className="spacer" />
        <SoundButton />
      </div>
      {v.phase === "break" && <Break v={v} />}
      {v.crowns && <Ending v={v} />}
      {pod && now ? (
        <Board {...props} pod={pod} now={now} />
      ) : (
        v.phase === "break" && <p>You're watching this round. You'll play soon.</p>
      )}
    </FxStage>
  );
}

function Break({ v }: { v: PlayerView }) {
  const arrow = v.moved === "up" ? "▲ Moving up! " : v.moved === "down" ? "▼ " : "";
  return (
    <div className="bp-break" role="status">
      {v.pod && v.slot !== null && (
        <h2>
          {arrow}You are in {v.pod.tier ? `Pod ${v.pod.tier}` : v.pod.name}, slot {v.slot + 1}
        </h2>
      )}
      {v.result && <p>Last round: {v.result.rows.map((r) => `${r.place}. ${r.name} ${r.points}`).join(" · ")}</p>}
    </div>
  );
}

function Ending({ v }: { v: PlayerView }) {
  return (
    <div className="bp-break" role="status">
      {v.crowns!.finals.length > 0 && <h2>👑 Finals Champion: {v.crowns!.finals.join(" and ")}</h2>}
      {v.crowns!.season.length > 0 && <h2>👑 Season leader: {v.crowns!.season.join(" and ")}</h2>}
      <ol>
        {v.top?.map((t) => (
          <li key={t.name} value={t.rank}>
            {t.name}: {t.total}
          </li>
        ))}
      </ol>
    </div>
  );
}

function Board({ view: v, act, paused, pod, now }: Props & { pod: PodInfo; now: PodNow }) {
  const { slot, pending } = v;
  const viewport = usePodViewport(pod, now, v.last, { mine: slot, ghost: pending?.move });
  const best = useHighlights(v.best);
  const seat = slot === null ? null : now.seats[slot];
  const can = v.phase === "play" && !!seat?.choosing && !pending?.locked && !paused && !now.paused;
  const at = { pod: pod.id, level: pod.level, turn: now.turn };
  const choose = (move: Move) => can && (move !== "wait" || v.waits > 0) && act({ type: "pick", ...at, move });
  const lock = () => can && pending?.move && act({ type: "lock", ...at, move: pending.move });

  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || !can) return;
      const move = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (move) choose(move);
      else if (e.key === "Enter") lock();
      else return;
      e.preventDefault();
    };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  });

  const news = v.last ? newsOf(v.last, (i) => pod.seats[i].name, slot) : [];
  return (
    <div className="bp-main">
      <div className="bp-stage">
        <MultiStage3D
          viewports={best ? [viewport, best.viewport] : [viewport]}
          layout={best ? { focus: viewport.id } : "grid"}
          onFinish={best?.onFinish}
          calm={v.calm}
          label={`${pod.name}'s board`}
          onCue={(id, name, cue) => {
            if (id !== viewport.id) return;
            const h = mixer.hear(name, pod.id, pod.id, [pod.id], performance.now());
            if (h) play(h.sound, (cue.data as CueData | undefined)?.wave ?? 0, h);
          }}
        />
      </div>
      <div className="bp-side">
        {v.phase === "play" && (
          <p>
            <strong>{pod.name}</strong> · turn {now.turn} of {pod.cap}
            {now.paused && " · paused"}
          </p>
        )}
        <Seats pod={pod} now={now} />
        <p className="bp-news" aria-live="polite">
          {news.slice(0, 3).join(" · ")}
        </p>
        {slot !== null && v.phase === "play" && (
          <div className="bp-controls">
            <div className="bp-pad">
              {ARROWS.map(([d, sign]) => (
                <button
                  key={d}
                  className={`bp-${d}`}
                  aria-label={`Roll ${d}`}
                  aria-pressed={pending?.move === d}
                  disabled={!can}
                  onClick={() => choose(d)}
                >
                  {sign}
                </button>
              ))}
            </div>
            <button
              aria-pressed={pending?.move === "wait"}
              disabled={!can || v.waits === 0}
              onClick={() => choose("wait")}
            >
              Wait ({v.waits} left)
            </button>
            <button className="primary mp-big" disabled={!can || !pending?.move} onClick={lock}>
              {pending?.locked ? "Locked in" : seat?.at ? "Lock in" : "Coming back…"}
            </button>
          </div>
        )}
        {slot === null && v.phase === "play" && (
          <>
            <p>
              {v.best
                ? "Your pod is done. Your best moments are in the corner. Watch another pod:"
                : "You're watching. Pick a pod:"}
            </p>
            {v.pods.map((p) => (
              <button key={p.id} aria-pressed={p.id === pod.id} onClick={() => act({ type: "watch", pod: p.id })}>
                {p.name}: {p.over ? "done" : `turn ${p.turn} of ${p.cap}`}
              </button>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
