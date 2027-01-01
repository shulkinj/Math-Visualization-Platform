import { useEffect, useMemo, useRef, useState } from "react";
import type { Timeline } from "../../core/engine3d";
import { fits, isHome, type Move, movesIn, roll, ROLLS } from "./board";
import { getsHome, isRoute, ROUTE_MAX, track } from "./run";
import type { Action } from "./rules";
import { boardScene, lookOf, stepTimeline } from "./scene";
import { nameOfMove, Sign, Stage, useRun, useViewport } from "./Stage";
import type { PlayerView, TeamView } from "./views";

const KEYS: Record<string, Move> = {
  ArrowUp: "n", ArrowDown: "s", ArrowLeft: "w", ArrowRight: "e", w: "n", s: "s", a: "w", d: "e", " ": "-",
}; // prettier-ignore
/** If the teacher's computer hasn't taken a change by now, show what it has instead. */
const FORGET_MS = 3000;

/**
 * This student's changes show at once, rather than after a trip to the teacher's computer and back. The last one is
 * kept until the game agrees with it.
 */
function useRoutes(team: TeamView, send: (block: number, route: string) => void) {
  const [draft, setDraft] = useState<{ block: number; route: string } | null>(null);
  const past = useRef<{ block: number; from: string; to: string }[]>([]);
  const settled = draft !== null && team.routes[draft.block] === draft.route;
  useEffect(() => {
    if (!draft) return;
    const timer = setTimeout(() => setDraft(null), settled ? 0 : FORGET_MS);
    return () => clearTimeout(timer);
  }, [draft, settled]);
  const key = team.routes.map((r, i) => (draft?.block === i ? draft.route : r)).join();
  const routes = useMemo(() => key.split(","), [key]);
  const set = (block: number, route: string, remember = true) => {
    if (remember) past.current.push({ block, from: routes[block], to: route });
    setDraft({ block, route });
    send(block, route);
  };
  /** What `undo` would bring back for this block. A teammate's change since then can't be undone. */
  const before = (block: number) => past.current.findLast((p) => p.block === block && p.to === routes[block]);
  const undo = (block: number) => {
    const last = before(block);
    if (!last) return null;
    past.current = past.current.slice(0, past.current.indexOf(last));
    set(block, last.from, false);
    return last.from;
  };
  return { routes, set, undo };
}

const list = (names: string[]) => names.join(names.length > 2 ? ", " : " and ").replace(/, ([^,]*)$/, " and $1");

/** Plan every block's route, look ahead turn by turn, and run them together. */
export function Planner({
  v,
  team,
  act,
  paused,
}: {
  v: PlayerView;
  team: TeamView;
  act: (a: Action) => void;
  paused: boolean;
}) {
  // prettier-ignore
  const { board, round, me } = v;
  const { routes, set, undo } = useRoutes(team, (block, route) => act({ type: "route", round, block, route }));
  const first = team.blocks.findIndex((b) => b.owner === me.id);
  const [chosen, setChosen] = useState(first < 0 ? 0 : first);
  const [turn, setTurn] = useState(0);
  const [step, setStep] = useState<Timeline | null>(null);

  const route = routes[chosen];
  const { goal, start } = board.blocks[chosen];
  const longest = Math.max(...routes.map((r) => r.length));
  const at = track(start, route)[Math.min(turn, route.length)];
  const home = turn > 0 && isHome(at, goal);
  const mine = team.blocks[chosen].mine;
  const can = mine && !team.running && !paused;
  const look = lookOf(board, chosen);

  /** Goes to a turn. Going on by one shows everybody's move. */
  const see = (to: number, all = routes) => {
    setStep(to === turn + 1 ? stepTimeline(board, all, to) : null);
    setTurn(to);
  };
  const change = (next: string, to: number) => {
    if (!can || next === route || !isRoute(board, chosen, next)) return;
    set(chosen, next);
    see(to, routes.map((r, i) => (i === chosen ? next : r))); // prettier-ignore
  };
  // What's on the screen is where the move starts. If the block is waiting there past its route's end, it waits first.
  const so = route.slice(0, turn).padEnd(turn, "-");
  const rolls = (m: Move) => can && !home && turn < ROUTE_MAX && fits(board, roll(at, m));
  const add = (m: Move) => rolls(m) && change(so + m + (m === "-" ? route.slice(turn) : ""), turn + 1);
  const back = () => {
    const was = can ? undo(chosen) : null;
    if (was !== null) see(Math.min(turn, was.length));
  };
  const waiting = turn > 0 && turn < route.length && route[turn - 1] === "-";
  const pick = (block: number) => {
    setChosen(block);
    setStep(null);
    setTurn(routes[block].length);
  };

  // After a bump, everyone looks at the turn just before it.
  const runs = useRef(team.runs);
  useEffect(() => {
    if (team.running || runs.current === team.runs) return;
    runs.current = team.runs;
    setStep(null);
    setTurn(team.last?.bumped.length ? team.last.turns - 1 : 0);
  }, [team.running, team.runs, team.last]);

  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const { target } = e;
      if (target instanceof HTMLInputElement || (e.key === " " && target instanceof HTMLButtonElement)) return;
      const move = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (move) add(move);
      else if (e.key === "Backspace") back();
      else if (e.key === "," && turn > 0) see(turn - 1);
      else if (e.key === "." && turn < longest) see(turn + 1);
      else if (Number(e.key) >= 1 && Number(e.key) <= routes.length) pick(Number(e.key) - 1);
      else return;
      e.preventDefault();
    };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  });

  const scene = useMemo(() => boardScene({ board, routes, turn, chosen }), [board, routes, turn, chosen]);
  const planning = useViewport("plan", board, scene, step);
  const running = useRun("run", board, team.running, team.runs);

  const names = (movers: readonly number[]) => list(movers.map((i) => lookOf(board, i).name));
  const { last } = team;
  const same = last?.routes.join() === routes.join();
  const voted = team.members.find((m) => m.id === me.id)?.voted ?? false;
  const asked = team.members.filter((m) => m.voted && m.id !== me.id).map((m) => m.name);
  const news = team.running
    ? "Rolling…"
    : team.asked
      ? `${asked.length ? `${list(asked)} asked to run.` : "Asking your team."} It starts soon, unless someone changes a route.`
      : !last
        ? v.mode === "clockwork"
          ? "Plan a whole route past the gray blocks, then run it."
          : "Plan a route for every block, then run them together."
        : last.bumped.length
          ? `Bump on turn ${last.turns}: ${names(last.bumped)} got in each other's way.`
          : last.done
            ? last.turns === v.best
              ? `Home in ${last.turns} turns. Nobody can do it in fewer!`
              : `Home in ${last.turns} turns. It can be done in ${v.best}.`
            : `No bumps, but ${last.home.length ? "not everyone is" : "nobody is"} home yet.`;
  const ownerOf = (i: number) => {
    const { owner } = team.blocks[i];
    if (team.members.length === 1) return "";
    if (owner === null) return "anyone";
    if (owner === me.id) return "you";
    return `${team.members.find((m) => m.id === owner)?.name ?? "?"}${team.blocks[i].mine ? " (you can help)" : ""}`;
  };
  const chips = (r: string, on: number) => (
    <span className="bp-chips">
      {movesIn(r).map((m, t) => (
        <i
          key={t}
          className={`${t === on - 1 ? "now" : ""} ${same && last?.bumped.length && t === last.turns - 1 ? "bad" : ""}`}
        >
          <Sign move={m} />
        </i>
      ))}
    </span>
  );

  return (
    <div className="bp-main">
      <Stage
        viewports={[team.running ? running : planning]}
        calm={v.calm}
        label={team.running ? "The run" : `The board after ${turn} turns`}
      />
      <div className="bp-side">
        <p className={`bp-news ${last?.bumped.length && !team.running && !team.asked ? "bad" : ""}`} role="status">
          {news}
        </p>
        {team.turns !== null && !team.running && (
          <div className="bp-done">
            <span>
              {team.points} points.{" "}
              {team.done ? (v.waiting ? `Waiting for ${v.waiting} more.` : "") : "Keep trying for more, or"}
            </span>
            {!(team.done && team.turns === v.best) && (
              <button onClick={() => act({ type: "done", round, on: !team.done })}>
                {team.done ? "Try again" : v.alone ? "Finish this board" : "We're done"}
              </button>
            )}
          </div>
        )}
        <ul className="bp-routes">
          {routes.map((r, i) => {
            const l = lookOf(board, i);
            return (
              <li key={i}>
                <button
                  aria-pressed={i === chosen}
                  aria-label={`${l.name} ${ownerOf(i)}: ${movesIn(r).map(nameOfMove).join(", ") || "no route yet"}`}
                  onClick={() => pick(i)}
                >
                  <span style={{ color: l.edge }}>
                    {l.sign} {l.name} <small>{ownerOf(i)}</small>
                  </span>
                  <small className="bp-far">
                    {getsHome(board, i, r) ? `home in ${r.length}` : r ? "" : "no route yet"}
                  </small>
                  {chips(r, turn)}
                </button>
              </li>
            );
          })}
          {board.loops.map((l, i) => {
            const { name, sign, edge } = lookOf(board, routes.length + i);
            return (
              <li key={`loop${i}`} className="bp-loop">
                <span style={{ color: edge }}>
                  {sign} {name} <small>repeats</small>
                </span>
                {/* The move it has just made. */}
                {chips(l.route, turn ? ((turn - 1) % l.route.length) + 1 : 0)}
              </li>
            );
          })}
        </ul>
        <div className="bp-look">
          <button aria-label="Back a turn" disabled={!!team.running || turn === 0} onClick={() => see(turn - 1)}>
            ‹
          </button>
          <label>
            Turn {turn} of {longest}
            <input
              type="range"
              min={0}
              max={Math.max(1, longest)}
              value={turn}
              disabled={!!team.running || !longest}
              onChange={(e) => see(Number(e.target.value))}
            />
          </label>
          <button aria-label="On a turn" disabled={!!team.running || turn >= longest} onClick={() => see(turn + 1)}>
            ›
          </button>
        </div>
        <div className="bp-controls">
          <div className="bp-pad" style={{ borderColor: look.edge }}>
            {ROLLS.map((m) => (
              <button
                key={m}
                className={`bp-${m}`}
                aria-label={`Roll ${nameOfMove(m)}`}
                disabled={!rolls(m)}
                onClick={() => add(m)}
              >
                {" "}
                {/* prettier-ignore */}
                <Sign move={m} />
              </button>
            ))}
            <button className="bp-wait" disabled={!rolls("-")} onClick={() => add("-")}>
              Wait
            </button>
          </div>
          <div className="bp-edit">
            <button disabled={!can} onClick={back}>
              Undo
            </button>
            {waiting ? (
              <button disabled={!can} onClick={() => change(route.slice(0, turn - 1) + route.slice(turn), turn - 1)}>
                Take out this wait
              </button>
            ) : (
              <button disabled={!can || !route} onClick={() => change("", 0)}>
                Clear
              </button>
            )}
            <button
              className="primary"
              disabled={!!team.running || paused || !longest}
              onClick={() => act({ type: "run", round, on: !voted })}
            >
              {voted ? "Don't run yet" : asked.length ? "Yes, run" : "Run"}
            </button>
          </div>
        </div>
        <p className="hint bp-hint">
          {!mine
            ? `${ownerOf(chosen)} plans ${look.name}.`
            : home
              ? `${look.name} is home on turn ${route.length}.`
              : turn < route.length
                ? "A roll from here replaces the rest of the route. A wait moves it back a turn."
                : ""}
        </p>
      </div>
    </div>
  );
}
