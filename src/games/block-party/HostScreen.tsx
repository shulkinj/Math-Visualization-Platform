import { useEffect, useState } from "react";
import { FxStage, SoundButton } from "../../components/fx";
import type { HostScreenProps } from "../../multiplayer/game";
import { play } from "./run";
import type { Choice } from "./rules";
import { Stage, useRun } from "./Stage";
import type { HostView } from "./views";
import "./styles.css";

type Props = HostScreenProps<HostView>;
type Send = (c: Choice) => void;

export default function HostScreen({ view: v, choose }: Props) {
  const send: Send = (c) => choose?.(c);
  return (
    <FxStage calm={v.calm} className="bp">
      <div className="bp-top">
        <strong>
          Board {v.round} of {v.rounds}
        </strong>
        <span className="spacer" />
        {v.phase === "play" && <button onClick={() => send({ do: "endRound" })}>End round now</button>}
        {v.phase === "show" && (
          <>
            <button aria-pressed={!!v.outcome?.answer} onClick={() => send({ do: "answer", on: !v.outcome?.answer })}>
              {v.outcome?.answer ? "Hide the answer" : "Show an answer"}
            </button>
            <button className="primary" onClick={() => send({ do: "next" })}>
              {v.round < v.rounds ? "Next board" : "Finish"}
            </button>
          </>
        )}
        <button aria-pressed={v.calm} onClick={() => send({ do: "calm", on: !v.calm })}>
          Calm
        </button>
        <SoundButton />
      </div>
      {v.phase === "show" ? (
        <Show key={v.round} v={v} />
      ) : v.phase === "over" ? (
        <Top v={v} title="Final scores" />
      ) : (
        <Now v={v} />
      )}
    </FxStage>
  );
}

/** While teams meet and plan: the board they all have, and how each is doing. Never how they're doing it. */
function Now({ v }: { v: HostView }) {
  const board = useRun("board", v.board, null);
  const solo = v.mode === "clockwork";
  const status = (t: HostView["teams"][number]) =>
    t.running ? "Rolling…" : t.waiting ? "About to run" : t.turns !== null ? `Home in ${t.turns}` : t.bumps ? `${t.bumps} ${t.bumps === 1 ? "bump" : "bumps"} so far` : "Planning"; // prettier-ignore
  return (
    <div className="bp-main">
      <Stage viewports={[board]} calm={v.calm} label="The board everyone has" />
      <div className="bp-side bp-wide">
        <h2>
          {v.phase === "meet"
            ? "Find your team"
            : solo
              ? "Get home past the gray blocks"
              : "Get every block home together"}
        </h2>
        <ul className={`bp-cards ${v.teams.length > 12 ? "bp-many" : ""}`}>
          {v.teams.map((t) => (
            <li key={t.id} className={t.done ? "done" : ""}>
              <strong>{t.name}</strong> {v.phase === "play" && <span>{status(t)}</span>}
              {!solo && <small>{t.members.join(", ")}</small>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** The best runs side by side, or an answer. */
function Show({ v }: { v: HostView }) {
  const [take, setTake] = useState(0);
  const [focus, setFocus] = useState<string | null>(null);
  const answer = v.outcome?.answer ? play(v.board, v.outcome.answer) : null;
  const [a, b, c, d] = v.replays;
  // Hooks can't run in a loop, so there's always room for four.
  const all = [
    useRun("run0", v.board, a?.run ?? null, take, 0.12),
    useRun("run1", v.board, b?.run ?? null, take, 0.12),
    useRun("run2", v.board, c?.run ?? null, take, 0.12),
    useRun("run3", v.board, d?.run ?? null, take, 0.12),
  ];
  const solved = useRun("answer", v.board, answer, take);
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFocus(null);
      else if (/^[1-4]$/.test(e.key)) setFocus(`run${Number(e.key) - 1}`);
    };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, []);
  const best = v.outcome?.best;
  const label = (words: string) => <div className="bp-label">{words}</div>;
  const viewports = answer
    ? [{ ...solved, overlay: label(`An answer: home in ${best}`) }]
    : v.replays.length
      ? v.replays.map((r, i) => ({
          ...all[i],
          overlay: label(`${r.name}: home in ${r.run.turns} · ${r.points} points`),
        }))
      : [all[0]];
  const shown = viewports.some((x) => x.id === focus) ? focus : null;
  const home = v.teams.filter((t) => t.turns !== null).length;
  return (
    <div className="bp-main">
      <Stage
        viewports={viewports}
        calm={v.calm}
        label={answer ? "An answer" : "The best runs"}
        focus={shown}
        loud={shown ?? undefined}
        onPress={(id) => viewports.length > 1 && setFocus(shown === id ? null : id)}
      />
      <div className="bp-side">
        <p>
          {home} of {v.teams.length} got {v.mode === "convoy" ? "every block " : ""}home. The fewest turns is {best}.
        </p>
        {(answer || v.replays.length > 0) && <button onClick={() => setTake(take + 1)}>Play again</button>}
        <Top v={v} title="Points" />
      </div>
    </div>
  );
}

function Top({ v, title }: { v: HostView; title: string }) {
  return (
    <div className="bp-words">
      <h2>{title}</h2>
      <ol>
        {v.top.map((t, i) => (
          <li key={i} value={t.rank}>
            {t.name} <strong>{t.total}</strong>
          </li>
        ))}
      </ol>
    </div>
  );
}
