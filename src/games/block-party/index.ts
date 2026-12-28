/** Block Party: everyone rolls a block to their own goal, on the same board, at the same time. See docs/games/block-party.md. */
import { defineGame } from "../../multiplayer/game";
import { podAdvice, type PodCount, type PodMode, type PodSettings, roundPlan } from "../../multiplayer/pods";
import { chooseMove, SKILLS, type Skill } from "./bots";
import meta from "./meta";
import { deadlineOf, isPlaying, seatOf } from "./pod";
import { type Action, MAX_BOTS, parseAction, reduce, scoresOf, start } from "./rules";
import { MAX_POD, podOf, type State, totalOf } from "./state";
import { type HostView, pendingOf, type PlayerView, viewForHost, viewForPlayer } from "./views";

interface Options {
  levels: number;
  podMode: string;
  finals: boolean;
  podCount: string;
  preferredPodSize: number;
}
const podSettings = (c: Options): PodSettings => ({
  levels: c.levels,
  mode: c.podMode as PodMode,
  finals: c.finals,
  podCount: c.podCount === "auto" ? "auto" : (Number(c.podCount) as PodCount),
  preferredPodSize: c.preferredPodSize,
  maxPodSize: MAX_POD,
});

const BIG_CLASS = "Stage 2's 8-slot maps or Team Steering handle bigger classes.";

/** A move for a bot that sees what a student sees. */
export function playView(v: PlayerView, skill: Skill, rng: () => number): Action | null {
  const { pod, now, slot, pending } = v;
  if (v.phase !== "play" || !pod || !now || slot === null || now.over || now.paused || pending?.locked) return null;
  const move = chooseMove({ map: pod.map, blocks: now.seats.map((s) => s.at), last: v.last }, slot, skill, rng);
  return move && { type: "lock", pod: pod.id, level: pod.level, turn: now.turn, move };
}

export default defineGame({
  meta,
  config: {
    levels: { type: "number", label: "Rounds", default: 3, min: 1, max: 8, step: 1 },
    podMode: {
      type: "select",
      label: "Pods",
      default: "shuffle",
      options: ["shuffle", "bracket"],
      optionLabels: {
        shuffle: "Shuffle: new opponents every round",
        bracket: "Bracket: leaders play leaders",
      },
      hint: "Everyone plays every round either way. Nobody is knocked out.",
    },
    finals: {
      type: "boolean",
      label: "End with the Finals",
      default: true,
      hint: "In the last round, the top pod plays for the championship.",
    },
    podCount: {
      type: "select",
      label: "Number of pods",
      default: "auto",
      options: ["auto", "1", "2", "3", "4"],
      optionLabels: { auto: "Automatic" },
    },
    preferredPodSize: {
      type: "number",
      label: "Players in a pod",
      default: 4,
      min: 2,
      max: MAX_POD,
      step: 1,
      hint: "A big class may need fuller pods than this.",
    },
    turnSeconds: {
      type: "number",
      label: "Most time for a turn (seconds)",
      default: 20,
      min: 5,
      max: 60,
      step: 5,
      hint: "A turn ends as soon as everyone in the pod has locked in.",
    },
    roundMinutes: {
      type: "number",
      label: "Most time for a round (minutes)",
      default: 9,
      min: 2,
      max: 20,
      step: 1,
    },
    practice: { type: "boolean", label: "Practice with bots", default: false, hint: "Try the game without a class." },
    bots: { type: "number", label: "Bots", default: 7, min: 1, max: MAX_BOTS, step: 1 },
    botSkill: {
      type: "select",
      label: "Bots' skill",
      default: "mixed",
      options: ["mixed", ...SKILLS],
      optionLabels: { mixed: "A mix", novice: "Novice", average: "Average", sharp: "Sharp" },
    },
  },
  hidesOption: (key, c) =>
    (key === "finals" && (c.podMode !== "bracket" || c.levels < 2)) ||
    (key === "preferredPodSize" && c.podCount !== "auto") ||
    (!c.practice && (key === "bots" || key === "botSkill")),
  timeline: (c) => roundPlan(podSettings(c)).map(({ label, text }) => ({ label, chips: [{ text }] })),
  setupNotes(c, players) {
    const settings = podSettings(c);
    // Before a room opens, someone practicing is on their own with the bots.
    const total = c.practice ? (Number.isFinite(players) ? players : 1) + c.bots : players;
    if (!Number.isFinite(total))
      return [
        "Up to 16 can play at once, in pods of up to 4. In a bigger class, some watch each round and take turns.",
      ];
    if (total === 1) return ["With one student, a bot plays too."];
    const seats = (settings.podCount === "auto" ? 4 : settings.podCount) * MAX_POD;
    return [...podAdvice(total, settings), ...(total > seats ? [BIG_CLASS] : [])];
  },

  init: ({ config: c, players, now, rng }): State => {
    const { mode, ...pods } = podSettings(c);
    return start(
      {
        settings: {
          levels: c.levels,
          mode,
          finals: pods.finals,
          podCount: pods.podCount,
          preferredPodSize: pods.preferredPodSize,
          turnMs: c.turnSeconds * 1000,
          roundMs: c.roundMinutes * 60_000,
        },
        players,
        bots: c.practice ? c.bots : 0,
        skill: c.botSkill === "mixed" ? null : (c.botSkill as Skill),
      },
      { now, rng },
    );
  },
  reduce,
  parseAction,
  viewForPlayer: (s: State, id): PlayerView => viewForPlayer(s, id),
  sendsChanges: true,
  viewForHost: (s: State): HostView => viewForHost(s),

  phase(s: State, playerId) {
    const round = s.settings.levels > 1 ? `Round ${s.level}` : "The game";
    if (s.phase === "over") return { label: "Finished", endsAt: null };
    if (s.phase === "results") return { label: "Final results", endsAt: s.endsAt };
    if (s.phase === "break") return { label: `${round} starts soon`, endsAt: s.endsAt };
    const pod = playerId === undefined ? undefined : podOf(s, playerId);
    if (!pod || !isPlaying(pod)) return { label: playerId === undefined ? round : "Watching", endsAt: s.endsAt };
    const seat = pod.seats[seatOf(pod, playerId!)];
    const label = !seat.at ? "Coming back" : seat.locked ? "Locked in" : "Choose your roll";
    return { label, endsAt: deadlineOf(pod), choosing: true };
  },
  isFinished: (s) => s.phase === "over",
  scores: (s) => scoresOf(s, (p) => totalOf(s, p)),
  secretOf: (s, id) => {
    const pending = pendingOf(s, id);
    return pending && { pending };
  },
  botAction: (v: PlayerView, rng) => playView(v, "average", rng),
});
