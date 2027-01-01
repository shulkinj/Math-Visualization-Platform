import { useState } from "react";
import { FxStage, SoundButton } from "../../components/fx";
import type { PlayerScreenProps } from "../../multiplayer/game";
import { Planner } from "./Planner";
import { play } from "./run";
import type { Action } from "./rules";
import { lookOf } from "./scene";
import { Stage, useRun } from "./Stage";
import type { PlayerView } from "./views";
import "./styles.css";

type Props = PlayerScreenProps<PlayerView, Action>;

export default function PlayerScreen({ view: v, act, paused }: Props) {
  const { team } = v;
  return (
    <FxStage calm={v.calm} className="bp">
      <div className="bp-top">
        <strong>
          Board {v.round} of {v.rounds}
        </strong>
        {v.mode === "convoy" && !v.alone && team && <span>{team.name}</span>}
        <span>
          {v.me.total} points
          {!v.alone && ` · ${v.me.rank} of ${v.me.of}`}
        </span>
        <span className="spacer" />
        <SoundButton />
      </div>
      {v.phase === "meet" && team && <Meet v={v} />}
      {v.phase === "play" && team && (
        <Planner key={`${v.round}:${team.id}`} v={v} team={team} act={act} paused={paused} />
      )}
      {v.phase === "show" && <Show key={v.round} v={v} act={act} />}
      {v.phase === "over" && (
        <div className="bp-words" role="status">
          <h2>You finished with {v.me.total} points.</h2>
          {!v.alone && (
            <ol>
              {v.top?.map((t, i) => (
                <li key={i} value={t.rank}>
                  {t.name}: {t.total}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </FxStage>
  );
}

function Meet({ v }: { v: PlayerView }) {
  const { members, blocks, name } = v.team!;
  const board = useRun("board", v.board, null);
  return (
    <div className="bp-main">
      <Stage viewports={[board]} calm={v.calm} label="The next board" />
      <div className="bp-side" role="status">
        <h2>You're in {name}</h2>
        <p>Find your team. Get every block home together, in as few turns as you can.</p>
        <ul className="bp-plain">
          {members.map((m) => (
            <li key={m.id}>
              {blocks.map((b, i) => b.owner === m.id && <Block key={i} v={v} i={i} />)}{" "}
              {m.id === v.me.id ? "You" : m.name}
            </li>
          ))}
          {blocks.some((b) => b.owner === null) && (
            <li>{blocks.map((b, i) => b.owner === null && <Block key={i} v={v} i={i} />)} Anyone</li>
          )}
        </ul>
      </div>
    </div>
  );
}

function Block({ v, i }: { v: PlayerView; i: number }) {
  const { sign, name, edge } = lookOf(v.board, i);
  return (
    <span style={{ color: edge }}>
      {sign} {name}{" "}
    </span>
  );
}

/** The round is over: their own best run, or an answer. */
function Show({ v, act }: { v: PlayerView; act: Props["act"] }) {
  const { team, outcome, replay, round } = v;
  const [take, setTake] = useState(0);
  const answer = outcome?.answer ? play(v.board, outcome.answer) : null;
  const run = answer ?? replay;
  const viewport = useRun(answer ? "answer" : "best", v.board, run, take);
  const best = outcome?.best;
  return (
    <div className="bp-main">
      <Stage viewports={[viewport]} calm={v.calm} label={answer ? "An answer" : "Your best run"} />
      <div className="bp-side" role="status">
        {team?.turns != null ? (
          <h2>
            Home in {team.turns} turns{team.turns === best && ", the fewest there can be"}
          </h2>
        ) : (
          <h2>{v.mode === "convoy" ? "Not every block got home this time" : "Not home this time"}</h2>
        )}
        <p>
          {team ? `${team.points} ${team.points === 1 ? "point" : "points"} for this board. ` : ""}
          {team?.turns !== best && `It can be done in ${best} turns.`}
        </p>
        {answer && <p>This is one way to do it in {best}.</p>}
        {run && <button onClick={() => setTake(take + 1)}>Watch again</button>}
        {v.alone ? (
          <>
            {!answer && team?.turns !== best && (
              <button onClick={() => act({ type: "answer", round })}>Show an answer</button>
            )}
            <button className="primary" onClick={() => act({ type: "next", round })}>
              {round < v.rounds ? "Next board" : "Finish"}
            </button>
          </>
        ) : (
          <p className="hint">Your teacher starts the next board.</p>
        )}
      </div>
    </div>
  );
}
