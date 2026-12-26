/** Development only, at #/games/half-plane-land-grab/fx-lab. Plays any moment of a scripted game, with made-up players. */
import { useEffect, useMemo, useState } from "react";
import { play, setSound, SOUND_NAMES, useFrameTimes } from "../../components/fx";
import { mulberry32 } from "../../core/math";
import { botAction } from "./bots";
import HostScreen from "./HostScreen";
import game from "./index";
import PlayerScreen from "./PlayerScreen";
import type { State } from "./state";
import { fence, Table } from "./table";
import type { Action } from "./rules";

const CLASS = "Ava & Ben,Brave Otter,Calm Fox,Sunny Owl,Witty Yak,Lucky Seal,Swift Hawk,Jolly Panda,Kind Lynx,Epic Crane,Bold Moose,Tidy Newt".split(","); // prettier-ignore

interface Moment {
  label: string;
  state: State;
}

/** Three neighbors, set up so every kind of result happens: a tighter fence wins, two tie, and one is left alone. */
function duel(calm: boolean): Moment[] {
  const t = new Table({ names: CLASS, players: 4, config: { rounds: 4, ramp: false, underdogReach: false } });
  const out: Moment[] = [];
  const keep = (label: string) => void out.push({ label, state: t.state });
  if (calm) t.send({ type: "host", command: "choose", choice: { type: "calm", on: true } });
  t.to("plan");
  const plots: [number, number][] = [[-6, -2], [2, -2], [-6, 6], [6, 6]]; // prettier-ignore
  const block = ([x, y]: [number, number]) =>
    [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => [x + dx, y + dy] as const));
  t.redraw(Object.fromEntries(plots.map((p, g) => [g, block(p)])), [[[-2, 0], 5], [[-2, -3], 3], [[-1, 2], 3], [[0, 6], 5], [[2, 3], 3]]); // prettier-ignore
  t.state = { ...t.state, players: t.state.players.map((p, i) => ({ ...p, hq: plots[i] })) };
  keep("Duel: planning");
  t.claim("p1", { anchor: [-5, -2], planes: [fence([-5, -3], [1, 2])] });
  keep("Duel: one locked in");
  t.claim("p2", { anchor: [1, -2], planes: [fence([1, -1], [-1, 1], -1, "dashed")] });
  t.claim("p3", { anchor: [-5, 6], planes: [fence([-3, 6], [1, 0], -1)] });
  t.claim("p4", { anchor: [5, 6], planes: [fence([3, 6], [1, 0], 1)] });
  keep("Duel: the reveal, with a tie");
  t.to("review");
  keep("Duel: what happened");
  return out;
}

/** A whole game with every twist, played by bots. */
function season(players: number, calm: boolean, teams: boolean): Moment[] {
  const t = new Table({
    names: CLASS,
    players,
    seed: 5,
    config: { rounds: 6, spice: "hot", mapSize: "roomy", reach: 5, ...(teams && { teamSize: "5" }) },
  });
  const rng = mulberry32(9);
  const out: Moment[] = [];
  const keep = (label: string) => void out.push({ label, state: t.state });
  if (calm) t.send({ type: "host", command: "choose", choice: { type: "calm", on: true } });
  while (t.state.phase !== "final" && out.length < 80) {
    const { phase, round } = t.state;
    if (phase === "intro") {
      keep(`Round ${round}: new twist, ${t.host.intro!.id}`);
      t.skip();
    } else if (phase === "plan") {
      const zone = t.state.zone ? `, ${t.state.zone.planes.length > 1 ? "band of " : ""}${t.state.zone.kind}` : "";
      keep(`Round ${round}: plan${zone}`);
      for (const p of t.state.players) {
        const a: Action | null = botAction(t.view(p.id), rng);
        if (a) t.send({ type: "action", playerId: p.id, action: a });
      }
      if (t.state.phase === "plan") t.skip();
    } else {
      keep(phase === "resolve" ? `Round ${round}: the reveal${t.state.zone ? `, ${t.state.zone.kind}` : ""}` : `Round ${round}: look back`);
      t.skip();
    }
  }
  keep("Final map and awards");
  return out;
} // prettier-ignore

const SECONDS: Partial<Record<State["phase"], number>> = { intro: 17, review: 5, final: 9 };

export default function FxLab() {
  const [players, setPlayers] = useState(8);
  const [calm, setCalm] = useState(false);
  const [teams, setTeams] = useState(false);
  const moments = useMemo(() => [...duel(calm), ...season(players, calm, teams)], [players, calm, teams]);
  const [index, setIndex] = useState(0);
  const [run, setRun] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [screen, setScreen] = useState<"host" | "player">("host");
  const [average, worst] = useFrameTimes();
  const { state } = moments[Math.min(index, moments.length - 1)];
  const go = (i: number) => (setIndex(Math.min(i, moments.length - 1)), setRun(run + 1));

  // The reveal runs on its own clock here, as it would on the host's.
  const key = `${run}-${players}-${calm}-${teams}-${index}`;
  const length = state.phase === "resolve" ? state.endsAt! : null;
  const remaining = useMemo(() => {
    let began = 0;
    return () => {
      if (length === null) return null;
      began ||= performance.now();
      return Math.max(0, length - (performance.now() - began));
    };
  }, [key, length]); // oxlint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!playing) return;
    const wait = length === null ? (SECONDS[state.phase] ?? 4) * 1000 : length + 300;
    const t = setTimeout(() => (index < moments.length - 1 ? setIndex(index + 1) : setPlaying(false)), wait);
    return () => clearTimeout(t);
  }, [playing, index, moments.length, state.phase, length, run]);

  return (
    <div className="lg-lab">
      <div className="lg-top">
        <strong>FX lab</strong>
        <button className="primary" onClick={() => (playing || go(0), setPlaying(!playing))}>{playing ? "Stop" : "Play it all"}</button>
        <button onClick={() => setRun(run + 1)}>Play this again</button>
        <button disabled={index >= moments.length - 1} onClick={() => go(index + 1)}>Next</button>
        <select value={index} aria-label="Moment" onChange={(e) => (go(Number(e.target.value)), setPlaying(false))}>
          {moments.map((m, i) => <option key={i} value={i}>{i + 1}. {m.label}</option>)}
        </select>
        <button aria-pressed={screen === "player"} onClick={() => setScreen(screen === "host" ? "player" : "host")}>{screen === "host" ? "Projector" : "Student"}</button>
        <select value={players} aria-label="Players" onChange={(e) => (setPlayers(Number(e.target.value)), setIndex(0))}>
          {[4, 8, 12, 24, 40].map((n) => <option key={n} value={n}>{n} players</option>)}
        </select>
        <label className="row"><input type="checkbox" checked={teams} onChange={(e) => (setTeams(e.target.checked), setIndex(0))} /> Teams</label>
        <label className="row"><input type="checkbox" checked={calm} onChange={(e) => setCalm(e.target.checked)} /> Calm</label>
        <span className="hint" data-testid="frames">{average.toFixed(1)} ms a frame, worst {worst.toFixed(0)}</span>
        <details>
          <summary>Sounds</summary>
          {SOUND_NAMES.map((n) => <button key={n} onClick={() => (setSound(true), play(n))}>{n}</button>)}
        </details>
      </div>
      {screen === "host" ? (
        <HostScreen key={key} view={game.viewForHost(state)} remaining={remaining} choose={() => go(index + 1)} />
      ) : (
        <PlayerScreen key={key} view={game.viewForPlayer(state, "p1")} me="p1" act={() => {}} paused={false} />
      )}
    </div>
  );
} // prettier-ignore
