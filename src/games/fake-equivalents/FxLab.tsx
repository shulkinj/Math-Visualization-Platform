/** Development only, at #/games/fake-equivalents/fx-lab. Plays any moment of a scripted round, with made-up players. */
import { useEffect, useMemo, useState } from "react";
import { useFrameTimes } from "../../components/fx";
import { mulberry32 } from "../../core/math";
import { defaultsOf } from "../../core/params";
import type { GameEvent } from "../../multiplayer/game";
import game from "./index";
import HostScreen from "./HostScreen";
import PlayerScreen from "./PlayerScreen";
import type { Action } from "./rules";
import type { State } from "./state";

const CLASS =
  "Ava & Ben,Brave Otter,Calm Fox,Sunny Owl,Witty Yak,Lucky Seal,Swift Hawk,Jolly Panda,Kind Lynx,Epic Crane,Bold Moose,Tidy Newt".split(
    ",",
  );
/** Ava and Brave Otter write the same fake, and it fools the most people. */
const FAKES = ["3x-2", "-2+3x", "x^2+x-6", "3x+6", "3x-5"];

interface Moment {
  label: string;
  state: State;
}

/** Runs the real rules, and keeps a copy at each moment worth seeing. */
function script(players: number, calm: boolean): Moment[] {
  let step = 0;
  let state: State = game.init({
    config: {
      ...defaultsOf(game.config),
      rounds: 2,
      minOptions: 6,
      podSize: 8,
      customPrompts: "3(x-2) = 3x-6 ; (x+3)^2 = x^2+6x+9 | x^2+9",
    } as never,
    players: Array.from({ length: players }, (_, i) => ({ id: `p${i}`, name: CLASS[i] ?? `Student ${i + 1}` })),
    now: 0,
    rng: mulberry32(5),
  });
  // The bank's own mistakes, so the ribbon has something to say.
  state.prompts[0].mistakes = [
    { expr: "3x − 2", label: "Forgot to multiply the second term", why: "The 3 multiplies every term inside." },
    { expr: "3x + 6", label: "Sign error", why: "3 times −2 is −6." },
    { expr: "x − 6", label: "Forgot to multiply the first term", why: "The 3 multiplies every term inside." },
  ];
  const out: Moment[] = [];
  const keep = (label: string) => out.push({ label, state });
  const send = (e: GameEvent<Action>) => {
    state = game.reduce(state, e, { now: 0, rng: mulberry32(++step) }).state;
  };
  const act = (i: number, a: object) =>
    send({ type: "action", playerId: `p${i}`, action: { round: state.round, ...a } as Action });
  const skip = () => send({ type: "host", command: "skip" });
  if (calm) send({ type: "host", command: "choose", choice: { type: "calm", on: true } });

  keep("Show");
  skip();
  keep("Write: thinking");
  act(0, { type: "submit", text: "3x-6" });
  keep("Write: that was TRUE");
  act(0, { type: "submit", text: FAKES[0] });
  keep("Write: accepted");
  act(0, { type: "lock" });
  keep("Write: locked in");
  for (let i = 1; i < players; i++) {
    act(i, { type: "submit", text: FAKES[i % FAKES.length] });
    if (i < players - 1) act(i, { type: "lock" });
  }
  keep("Write: nearly everyone");
  act(players - 1, { type: "lock" });
  keep("Build: deal and shuffle");
  skip();
  keep("Vote: cards");
  act(0, { type: "test", x: 2 });
  keep("Vote: test a number");
  for (const pod of state.pods) {
    const real = pod.cards.findIndex((c) => c.kind === "real");
    const best = pod.cards.findIndex((c) => c.text === "3x − 2" || c.text === "−2 + 3x");
    pod.players.forEach((id, i) => {
      const mine = (c: number) => c < 0 || pod.cards[c].authors.includes(id);
      const other = pod.cards.findIndex((_, c) => c !== real && !mine(c));
      const card = mine(best) ? (i % 2 ? other : real) : best;
      act(Number(id.slice(1)), { type: "vote", card });
    });
  }
  keep("Vote: picked");
  act(0, { type: "lockVote" });
  keep("Vote: locked");
  skip();
  for (let first = true; state.phase === "reveal"; first = false) {
    const beat = game.viewForHost(state).pods![0].beats.at(-1)!;
    const votes = "voters" in beat ? beat.voters.length : 0;
    keep(
      first
        ? "Reveal: drumroll"
        : beat.k === "real"
          ? "Reveal: the truth"
          : beat.k === "fake" && beat.house
            ? "Reveal: the game's own"
            : `Reveal: a fake with ${votes}`,
    );
    skip();
  }
  keep("Proof");
  skip();
  keep("Scores");
  skip();
  keep("Double Trouble");
  while (state.phase !== "debrief") skip();
  keep("Debrief");
  return out.filter((m, i) => i === 0 || m.state !== out[i - 1].state);
}

export default function FxLab() {
  const [players, setPlayers] = useState(6);
  const [calm, setCalm] = useState(false);
  const moments = useMemo(() => script(players, calm), [players, calm]);
  const [index, setIndex] = useState(0);
  const [run, setRun] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [screen, setScreen] = useState<"host" | "player">("host");
  const [average, worst] = useFrameTimes();
  const { state } = moments[Math.min(index, moments.length - 1)];

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(
      () => (index < moments.length - 1 ? setIndex(index + 1) : setPlaying(false)),
      state.phase === "reveal" || state.phase === "proof" ? 6000 : 3800,
    );
    return () => clearTimeout(t);
  }, [playing, index, moments.length, state.phase]);

  const key = `${run}-${players}-${calm}`;
  return (
    <div className="fe-lab">
      <div className="fe-top">
        <strong>FX lab</strong>
        <button className="primary" onClick={() => (setIndex(0), setRun(run + 1), setPlaying(!playing))}>
          {playing ? "Stop" : "Play it all"}
        </button>
        <button onClick={() => setRun(run + 1)}>Play this again</button>
        <select
          value={index}
          style={{ width: "auto" }}
          onChange={(e) => (setIndex(Number(e.target.value)), setPlaying(false))}
        >
          {moments.map((m, i) => (
            <option key={i} value={i}>
              {i + 1}. {m.label}
            </option>
          ))}
        </select>
        <button aria-pressed={screen === "player"} onClick={() => setScreen(screen === "host" ? "player" : "host")}>
          {screen === "host" ? "Projector" : "Student"}
        </button>
        <select value={players} style={{ width: "auto" }} onChange={(e) => setPlayers(Number(e.target.value))}>
          {[6, 12, 24, 40].map((n) => (
            <option key={n} value={n}>
              {n} players
            </option>
          ))}
        </select>
        <label className="row">
          <input type="checkbox" checked={calm} onChange={(e) => setCalm(e.target.checked)} /> Calm
        </label>
        <span className="hint" data-testid="frames">
          {average.toFixed(1)} ms a frame, worst {worst.toFixed(0)}
        </span>
      </div>
      {screen === "host" ? (
        <HostScreen
          key={key}
          view={game.viewForHost(state)}
          choose={() => setIndex(Math.min(index + 1, moments.length - 1))}
        />
      ) : (
        <PlayerScreen key={key} view={game.viewForPlayer(state, "p0")} me="p0" act={() => {}} paused={false} />
      )}
    </div>
  );
}
