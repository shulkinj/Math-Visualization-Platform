/** Block Party: plan whole routes, then roll every block at once. See docs/games/block-party.md. */
import { defineGame, type PhaseInfo } from "../../multiplayer/game";
import { podSizes } from "../../multiplayer/pods";
import { chooseAction } from "./bots";
import { type Difficulty, DIFFICULTIES } from "./boards";
import meta from "./meta";
import { type Action, blocksFor, difficultyOf, parseAction, reduce, start } from "./rules";
import { type Mode, type Settings, type State, teamOf, totalOf } from "./state";
import { type HostView, type PlayerView, secretOf, viewForHost, viewForPlayer } from "./views";

interface Options {
  mode: string;
  rounds: number;
  difficulty: string;
  teamSize: string;
  mix: boolean;
  minutes: number;
}
const settingsOf = (c: Options): Settings => ({
  mode: c.mode as Mode,
  rounds: c.rounds,
  difficulty: c.difficulty as Difficulty | "climb",
  teamSize: Number(c.teamSize) as Settings["teamSize"],
  mix: c.mix,
  roundMs: c.minutes === 0 ? null : c.minutes * 60_000,
});

export default defineGame({
  meta,
  config: {
    mode: {
      type: "select",
      label: "Game",
      default: "convoy",
      options: ["convoy", "clockwork"],
      optionLabels: {
        convoy: "Convoy: get a whole team of blocks home together",
        clockwork: "Clockwork: get one block past the gray ones",
      },
      hint: "Teams play Convoy. In Clockwork, everyone works alone.",
    },
    difficulty: {
      type: "select",
      label: "Boards",
      default: "climb",
      options: ["climb", ...DIFFICULTIES],
      optionLabels: { climb: "Easy to hard", easy: "Easy", medium: "Medium", hard: "Hard" },
    },
    rounds: { type: "number", label: "Rounds", default: 4, min: 1, max: 6, step: 1 },
    teamSize: {
      type: "select",
      label: "Team size",
      default: "4",
      options: ["2", "3", "4"],
      optionLabels: { "2": "Pairs, with two blocks each", "3": "Up to 3, on boards with 3 blocks", "4": "Up to 4" },
    },
    mix: {
      type: "boolean",
      label: "New teams every round",
      default: false,
      hint: "Off, students keep the same team.",
    },
    minutes: {
      type: "number",
      label: "Most time for a round (minutes)",
      default: 6,
      min: 0,
      max: 20,
      step: 1,
      hint: "A round ends sooner if every team is happy with its score. 0 for no limit.",
    },
  },
  hidesOption: (key, c) => c.mode === "clockwork" && (key === "teamSize" || key === "mix"),
  timeline: (c) =>
    Array.from({ length: c.rounds }, (_, i) => {
      const level = difficultyOf(settingsOf(c), i + 1);
      const blocks = blocksFor(settingsOf(c));
      return {
        label: `R${i + 1}`,
        chips: [{ text: level }, ...(blocks > 1 ? [{ text: `${blocks} blocks` }] : [])],
      };
    }),
  setupNotes(c, players) {
    if (c.mode === "clockwork") return ["Everyone gets the same board and works at their own speed."];
    if (!Number.isFinite(players) || players < 1)
      return ["Everyone plays every round, whatever the size of the class."];
    if (players === 1) return ["One student plans every block."];
    const size = Number(c.teamSize);
    const sizes = [...new Set(podSizes(players, Math.ceil(players / size), size))];
    const teams = Math.ceil(players / size);
    return [`${teams} ${teams === 1 ? "team" : "teams"} of ${sizes.join(" or ")}, all on the same board.`];
  },

  init: ({ config, players, now, rng }): State => start(settingsOf(config), players, { now, rng }),
  reduce,
  parseAction,
  viewForPlayer: (s: State, id): PlayerView => viewForPlayer(s, id),
  sendsChanges: true,
  viewForHost: (s: State): HostView => viewForHost(s),

  phase(s: State, playerId): PhaseInfo {
    if (s.phase === "over") return { label: "Finished", endsAt: null };
    if (s.phase === "meet") return { label: "Find your team", endsAt: s.endsAt };
    if (s.phase === "show") return { label: "The best runs", endsAt: null };
    const team = playerId === undefined ? undefined : teamOf(s, playerId);
    const label = playerId === undefined ? `Round ${s.round}` : team?.running ? "Running" : "Plan your routes";
    return { label, endsAt: s.endsAt, choosing: true };
  },
  isFinished: (s) => s.phase === "over",
  scores: (s) => Object.fromEntries(s.players.map((p) => [p.id, totalOf(s, p)])),
  secretOf,
  sharesSecrets: (s, owner, viewer) => teamOf(s, owner) === teamOf(s, viewer),
  botAction: (v: PlayerView, rng): Action | null => chooseAction(v, rng),
});
