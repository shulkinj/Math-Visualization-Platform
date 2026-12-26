/** Development only, at #/games/fake-equivalents/fx-lab. Plays any moment of a scripted round, with made-up players. */
import { useEffect, useMemo, useState } from "react";
import { play, setSound, SOUND_NAMES, useFrameTimes } from "../../components/fx";
import { mulberry32 } from "../../core/math";
import { defaultsOf } from "../../core/params";
import type { GameEvent } from "../../multiplayer/game";
import game from "./index";
import HostScreen from "./HostScreen";
import PlayerScreen from "./PlayerScreen";
import type { Action } from "./rules";
import type { Challenge } from "./challenges";
import { isTarget, type Card, type State } from "./state";

const CLASS =
  "Ava & Ben,Brave Otter,Calm Fox,Sunny Owl,Witty Yak,Lucky Seal,Swift Hawk,Jolly Panda,Kind Lynx,Epic Crane,Bold Moose,Tidy Newt".split(
    ",",
  );
/** Ava and Brave Otter write the same fake, and it fools the most people. */
const FAKES = ["3x-2", "-2+3x", "x^2+x-6", "3x+6", "3x-5"];

interface Moment {
  label: string;
  state: State;
  /** Whose screen to show as the student's. */
  me: string;
}

/** Runs the real rules, and keeps a copy at each moment worth seeing. */
class Script {
  readonly out: Moment[] = [];
  state: State;
  private step = 0;
  constructor(players: number, calm: boolean, config: object) {
    this.state = game.init({
      config: { ...defaultsOf(game.config), podSize: 8, ...config } as never,
      players: Array.from({ length: players }, (_, i) => ({ id: `p${i}`, name: CLASS[i] ?? `Student ${i + 1}` })),
      now: 0,
      rng: mulberry32(5),
    });
    if (calm) this.send({ type: "host", command: "choose", choice: { type: "calm", on: true } });
  }
  keep = (label: string, me = "p0") => void this.out.push({ label, state: this.state, me });
  send = (e: GameEvent<Action>) => {
    this.state = game.reduce(this.state, e, { now: 0, rng: mulberry32(++this.step) }).state;
  };
  act = (i: number, a: object) =>
    this.send({ type: "action", playerId: `p${i}`, action: { round: this.state.round, ...a } as Action });
  skip = () => this.send({ type: "host", command: "skip" });
  to(phase: State["phase"], round = this.state.round) {
    while (this.state.phase !== phase || this.state.round < round) this.skip();
  }
  /** Everyone votes for the card most like `text`, except the odd ones, who find the right one. */
  vote(isBest: (c: Card) => boolean, bet = false) {
    for (const pod of this.state.pods) {
      const real = pod.cards.findIndex(isTarget);
      const best = pod.cards.findIndex(isBest);
      pod.players.forEach((id, i) => {
        const mine = (c: number) => c < 0 || pod.cards[c].authors.includes(id);
        const other = pod.cards.findIndex((_, c) => c !== real && !mine(c));
        const n = Number(id.slice(1));
        this.act(n, { type: "vote", card: mine(best) ? (i % 2 ? other : real) : i % 4 === 3 ? real : best });
        if (bet) this.act(n, { type: "wager", chips: 1 + (i % 3) });
      });
    }
  }
}

function script(players: number, calm: boolean): Moment[] {
  const s = new Script(players, calm, {
    rounds: 2,
    minOptions: 6,
    customPrompts: "3(x-2) = 3x-6 ; (x+3)^2 = x^2+6x+9 | x^2+9",
  });
  const { keep, act, skip } = s;
  // The bank's own mistakes, so the ribbon has something to say.
  s.state.prompts[0].mistakes = [
    { expr: "3x − 2", label: "Forgot to multiply the second term", why: "The 3 multiplies every term inside." },
    { expr: "3x + 6", label: "Sign error", why: "3 times −2 is −6." },
    { expr: "x − 6", label: "Forgot to multiply the first term", why: "The 3 multiplies every term inside." },
  ];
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
  s.vote((c) => c.text === "3x − 2" || c.text === "−2 + 3x");
  keep("Vote: picked");
  act(0, { type: "lockVote" });
  keep("Vote: locked");
  skip();
  for (let first = true; s.state.phase === "reveal"; first = false) {
    const beat = game.viewForHost(s.state).pods![0].beats.at(-1)!;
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
  s.to("debrief");
  keep("Debrief");
  return s.out.filter((m, i) => i === 0 || m.state !== s.out[i - 1].state);
}

/** Every moment the twists add. */
function twists(players: number, calm: boolean): Moment[] {
  const s = new Script(players, calm, {
    rounds: 4,
    spice: "custom",
    matchPoint: true,
    matchPointStart: 2,
    constraints: true,
    constraintsStart: 3,
    truthsPlacement: "finale",
    customPrompts: Array(4).fill("3(x-2) = 3x-6 | 3x-2 | 3x+6 | x-6").join(";"),
  });
  const { keep, act, skip } = s;
  const give = (challenge: Challenge) => {
    const { entries } = s.state;
    s.state = { ...s.state, entries: { ...entries, p0: { ...entries.p0, challenge } } };
  };
  const others = (texts: string[]) => {
    for (let i = 1; i < players; i++) {
      // Whoever has a card that this doesn't fit gets another that does.
      const { entries } = s.state;
      s.state = { ...s.state, entries: { ...entries, [`p${i}`]: { ...entries[`p${i}`], challenge: undefined } } };
      act(i, { type: "submit", text: texts[i % texts.length] });
    }
  };

  s.to("write", 1);
  act(0, { type: "submit", text: FAKES[0] });
  others(FAKES);
  s.to("vote");
  s.vote((c) => c.authors.includes("p1"));

  s.to("intro", 2);
  keep("Twist: Match-Point");
  s.to("write");
  give({ k: "match", x0: 2 });
  keep("Match-Point: a target");
  act(0, { type: "submit", text: "3x-2" });
  keep("Match-Point: a miss");
  act(0, { type: "submit", text: FAKES[2] });
  keep("Match-Point: a hit");
  others(FAKES.filter((f) => f !== FAKES[2]));
  s.to("vote");
  s.vote((c) => c.authors.includes("p0"));
  s.to("reveal");
  const latest = () => game.viewForPlayer(s.state, "p0").reveal!.beats.at(-1)!;
  while (!("liars" in latest())) skip();
  keep("Reveal: Perfect Liar");

  s.to("intro", 3);
  keep("Twist: Constraint Cards");
  s.send({ type: "join", player: { id: "late", name: "Late Lion" }, back: false });
  keep("Student: a late arrival's pile", "late");
  s.to("write");
  give({ k: "card", card: "division" });
  keep("Cards: dealt");
  act(0, { type: "submit", text: "(6x-2)/2" });
  keep("Cards: done");
  act(0, { type: "swap" });
  keep("Cards: swapped");

  s.to("stakes");
  keep("Before the final");
  s.to("intro");
  keep("Twist: Two Truths and a Lie");
  skip();
  keep("Twist: Wagers");
  s.to("write");
  give({ k: "card", card: "wild" });
  keep("Two Truths: writing");
  act(0, { type: "submit", text: "3x-5" });
  keep("Two Truths: not equal");
  act(0, { type: "submit", text: "(6x-12)/2" });
  keep("Two Truths: a disguise");
  others(["3x-2*3", "x+x+x-6", "3(x+1)-9", "2x+x-6"]);
  s.to("vote");
  keep("Two Truths: find the imposter");
  s.vote((c) => c.authors.includes("p0"), true);
  keep("Wagers: chips on the vote");
  s.to("reveal");
  for (let accused = false; s.state.phase === "reveal"; skip()) {
    const beat = latest();
    if (beat.k === "true" && beat.voters.length && !accused) {
      accused = true;
      keep("Reveal: a true card, accused");
    }
    if (beat.k === "lie") keep("Reveal: the imposter");
    if (beat.k === "chips") keep("Reveal: chips settle");
  }
  keep("Proof: Two Truths");
  s.to("debrief");
  keep("Debrief: with twists");
  return s.out;
}

export default function FxLab() {
  const [players, setPlayers] = useState(6);
  const [calm, setCalm] = useState(false);
  const moments = useMemo(() => [...script(players, calm), ...twists(players, calm)], [players, calm]);
  const [index, setIndex] = useState(0);
  const [run, setRun] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [screen, setScreen] = useState<"host" | "player">("host");
  const [average, worst] = useFrameTimes();
  const { state, me } = moments[Math.min(index, moments.length - 1)];

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(
      () => (index < moments.length - 1 ? setIndex(index + 1) : setPlaying(false)),
      state.phase === "intro" ? 13_000 : state.phase === "reveal" || state.phase === "proof" ? 6000 : 3800,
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
        <details>
          <summary>Sounds</summary>
          {SOUND_NAMES.map((n) => (
            <button key={n} onClick={() => (setSound(true), play(n))}>
              {n}
            </button>
          ))}
        </details>
      </div>
      {screen === "host" ? (
        <HostScreen
          key={key}
          view={game.viewForHost(state)}
          choose={() => setIndex(Math.min(index + 1, moments.length - 1))}
        />
      ) : (
        <PlayerScreen key={key} view={game.viewForPlayer(state, me)} me={me} act={() => {}} paused={false} />
      )}
    </div>
  );
}
