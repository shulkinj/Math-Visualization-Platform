import { useEffect, useMemo } from "react";
import { FxStage, play, SoundButton } from "../../components/fx";
import { MultiStage3D } from "../../components/stage3d";
import type { PlayerScreenProps } from "../../multiplayer/game";
import { PodMixer } from "./audio";
import { type Direction, follow, type Move, standing } from "./board";
import { PLAN_MAX } from "./pod";
import { Seats, turnOf, useHighlights, usePodViewport } from "./PodStage";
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
  const { slot, plan } = v;
  const moves = plan?.moves ?? [];
  const planKey = moves.join();
  // The same list until it changes, so the scene isn't rebuilt for every message.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const steady = useMemo(() => moves, [planKey]);
  const viewport = usePodViewport(pod, now, v.last, { mine: slot, plan: steady });
  const best = useHighlights(v.best);
  const seat = slot === null ? null : now.seats[slot];
  const can = v.phase === "play" && !!plan && !!seat && !now.over && !paused && !now.paused;
  const path = slot === null ? [] : follow(pod.map, seat!.at ?? standing(pod.map.slots[slot].start), moves, pod.map.slots[slot].goal); // prettier-ignore
  // A plan stops at a fall or at the goal.
  const more = can && moves.length < PLAN_MAX && !path.at(-1)?.end;
  const waits = v.waits - moves.filter((m) => m === "wait").length;
  const where = { pod: pod.id, level: pod.level, run: plan?.run ?? 0 };
  const add = (move: Move) => more && (move !== "wait" || waits > 0) && act({ type: "add", ...where, move });
  const drop = (type: "undo" | "clear") => can && moves.length > 0 && act({ type, ...where });
  const others = now.seats.filter((s, i) => i !== slot && s.choosing && !s.ready && !s.away).length;

  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || !can) return;
      const move = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (move) add(move);
      else if (e.key === "Backspace") drop("undo");
      else if (e.key === "Escape") drop("clear");
      else return;
      e.preventDefault();
    };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  });

  const news = v.last ? newsOf(v.last, (i) => pod.seats[i].name, slot) : [];
  if (v.dropped) news.splice(1, 0, "Your plan was cleared");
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
            <div className="bp-plan">
              <ol aria-label="Your plan">
                {Array.from({ length: PLAN_MAX }, (_, i) => (
                  <li key={i} className={moves[i] && (path[i]?.end ?? "set")}>
                    {moves[i] ? <Sign move={moves[i]} /> : i + 1}
                  </li>
                ))}
              </ol>
              <span role="status">
                {moves.length
                  ? others
                    ? `Ready. Waiting for ${others}`
                    : "Ready"
                  : seat?.at
                    ? "Plan up to 3 rolls"
                    : "Back soon. Plan your next lap"}
              </span>
            </div>
            <div className="bp-pad">
              {ARROWS.map(([d]) => (
                <button key={d} className={`bp-${d}`} aria-label={`Roll ${d}`} disabled={!more} onClick={() => add(d)}>
                  <Sign move={d} />
                </button>
              ))}
            </div>
            <button disabled={!more || waits <= 0} onClick={() => add("wait")}>
              Wait ({waits} left)
            </button>
            <div className="bp-edit">
              <button disabled={!can || !moves.length} onClick={() => drop("undo")}>
                Undo
              </button>
              <button disabled={!can || !moves.length} onClick={() => drop("clear")}>
                Clear
              </button>
            </div>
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

/** An arrow the way that roll goes on the screen. */
function Sign({ move }: { move: Move }) {
  if (move === "wait") return <span aria-label="wait">⏸</span>;
  const sign = ARROWS.find(([d]) => d === move)![1];
  return (
    <span aria-label={move} style={{ display: "block", rotate: `${turnOf(move)}deg` }}>
      {sign}
    </span>
  );
}
