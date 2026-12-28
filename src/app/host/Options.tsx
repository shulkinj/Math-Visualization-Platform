import type { ReactNode } from "react";
import { Controls } from "../../components/Controls";
import { readApproved } from "../../core/nicknamePass";
import type { ParamSchema } from "../../core/types";
import type { BotSkill } from "../../multiplayer/game";
import { TEAM_NAMES } from "../../multiplayer/hostSession";
import { getGameMeta } from "../../multiplayer/registry";
import { useHostStore, type Way } from "./hostStore";
import { useSetup } from "./useSetup";

const SKILLS: { key: BotSkill; name: string; hint: string }[] = [
  { key: "easy", name: "Easy", hint: "They mostly guess. Good for learning the rules." },
  { key: "medium", name: "Medium", hint: "They go for points, and make some mistakes." },
  { key: "hard", name: "Hard", hint: "They think ahead, and about everyone else too." },
  { key: "mixed", name: "A mix", hint: "Some of each." },
];

/** How many bots, and how good. The same for every game. */
export function BotOptions({ gameId, way }: { gameId: string; way: Way }) {
  const { bots, range } = useSetup(gameId, way);
  const { setBots } = useHostStore();
  const { count, skill } = bots;
  return (
    <div role="group" aria-label="Bots">
      <label className="control">
        <div className="control-label">
          <span>{way === "alone" ? "Bots to play against" : "Add bots"}</span>
          <span className="control-value">{count}</span>
        </div>
        <input
          type="range"
          min={range[0]}
          max={range[1]}
          value={count}
          onChange={(e) => setBots(gameId, { [way]: Number(e.target.value) })}
        />
      </label>
      {count > 0 && (
        <div className="mp-levels" role="group" aria-label="How good the bots are">
          {SKILLS.map((s) => (
            <button
              key={s.key}
              type="button"
              aria-pressed={skill === s.key}
              onClick={() => setBots(gameId, { skill: s.key })}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}
      <p className="hint" role="status">
        {count > 0
          ? `${SKILLS.find((s) => s.key === skill)!.hint} They see only what you'd see in their place.`
          : "Bots fill empty seats, so a few people can play a bigger game."}
      </p>
    </div>
  );
}

/** Teams, and what students may call themselves. Only for a room. */
export function RoomOptions({ gameId }: { gameId: string }) {
  const { nameMode, setNameMode, teams, setTeams } = useHostStore();
  const nicknames = readApproved().length;
  const supportsTeams = getGameMeta(gameId)?.supportsTeams;
  return (
    <>
      {supportsTeams && (
        <label className="control">
          <div className="control-label">Teams</div>
          <select value={teams} onChange={(e) => setTeams(Number(e.target.value))}>
            <option value={0}>No teams</option>
            {TEAM_NAMES.slice(1).map((_, i) => (
              <option key={i} value={i + 2}>
                {i + 2} teams
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="control">
        <div className="control-label">Student names</div>
        <select value={nameMode} onChange={(e) => setNameMode(e.target.value === "custom" ? "custom" : "generated")}>
          <option value="generated">Pick from made-up names</option>
          <option value="custom">Type their own, unchecked</option>
        </select>
        {nicknames > 0 && (
          <p className="hint">Students can also use a nickname you've approved. This browser has {nicknames}.</p>
        )}
      </label>
    </>
  );
}

/** Some of the game's options. */
function Choices({ gameId, way, which }: { gameId: string; way: Way; which: "main" | "more" }) {
  const setup = useSetup(gameId, way);
  const { setConfig } = useHostStore();
  const { def, values } = setup;
  const schema: ParamSchema = setup[which];
  return (
    <Controls
      title={null}
      schema={schema}
      values={values}
      onChange={(key, value) => setConfig(gameId, key, value)}
      isLocked={() => false}
      problemWith={(key, option) => def.problemWith?.(key, option, values as never) ?? null}
    />
  );
}

/** The game's options: the main ones, then the others folded away. `children` go between them. */
export function GameOptions({ gameId, way, children }: { gameId: string; way: Way; children?: ReactNode }) {
  const { def, values, more } = useSetup(gameId, way);
  const steps = def.timeline?.(values as never) ?? [];
  return (
    <>
      <Choices gameId={gameId} way={way} which="main" />
      {steps.length > 0 && (
        <ol className="mp-timeline" aria-label="What each round will have">
          {steps.map((s) => (
            <li key={s.label}>
              <strong>{s.label}</strong>
              {s.chips.map((c) => (
                <span key={c.text} className={c.fresh ? "mp-fresh" : ""}>
                  {c.fresh && "+ "}
                  {c.text}
                </span>
              ))}
            </li>
          ))}
        </ol>
      )}
      {children}
      {Object.keys(more).length > 0 && (
        <details className="mp-more">
          <summary>More options</summary>
          <Choices gameId={gameId} way={way} which="more" />
        </details>
      )}
    </>
  );
}
