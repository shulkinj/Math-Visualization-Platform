/** Slope Snipers has two rulesets that share bases, slopes and exact lines. Each keeps its own state. */
import { defineGame, type GameEvent, type GameStep } from "../../multiplayer/game";
import { playClassic, playFleet } from "./bots";
import { classic } from "./classic";
import * as Classic from "./classic";
import { fleet, FLEET_POD, type Action as FleetAction, type HostView, type PlayerView, type State } from "./fleet/game";
import { MAX_CHESTS } from "./fleet/treasure";
import meta from "./meta";

export type AnyState = Classic.State | State;
export type AnyAction = Classic.Action | FleetAction;
export type AnyHostView = Classic.HostView | HostView;
export type AnyPlayerView = Classic.PlayerView | PlayerView;

const EVENT_ONLY = ["eventMirror", "eventSwap", "eventDrift", "eventPreview"];
const FLEET_ONLY = [
  "volleys",
  "energyPerVolley",
  "arenaHalfSize",
  "scanSides",
  "treasure",
  "intersectionHints",
  "relocateRange",
  "announceMoves",
  "showThreats",
  "events",
  "eventEvery",
  ...EVENT_ONLY,
];
const CLASSIC_ONLY = ["rounds"];

export default defineGame({
  meta,
  config: {
    ruleset: {
      type: "select",
      label: "Rules",
      default: "classic",
      options: ["classic", "fleet"],
      optionLabels: { classic: "Classic: shared targets", fleet: "Fleet: find the hidden vaults" },
    },
    rounds: { type: "number", label: "Rounds", default: 8, min: 1, max: 15, step: 1 },
    volleys: { type: "number", label: "Volleys", default: 8, min: 1, max: 10, step: 1 },
    energyPerVolley: {
      type: "number",
      label: "Energy each volley",
      default: 3,
      min: 1,
      max: 4,
      step: 1,
      hint: "Firing, scanning or a shield costs 1. Moving a vault costs 2.",
    },
    arenaHalfSize: {
      type: "number",
      label: "Board size",
      default: 12,
      min: 6,
      max: 14,
      step: 1,
      hint: "How far the grid goes from the center each way. On a smaller board, vaults are found sooner.",
    },
    scanSides: {
      type: "boolean",
      label: "Scans count both sides",
      default: true,
      hint: "A scan says how many rival vaults are above, on and below the line. Off, it only says yes or no.",
    },
    treasure: {
      type: "number",
      label: "Floating treasure",
      default: 2,
      min: 0,
      max: MAX_CHESTS,
      step: 1,
      hint: "Chests everyone can see. One is worth 3 coins and the others 1. If two rivals hit the same one, it sinks.",
    },
    intersectionHints: {
      type: "boolean",
      label: "Mark where hit lines cross",
      default: false,
      hint: "Rings grid points where a student's hit line crosses another line that hit something. Not every ring is a vault.",
    },
    relocateRange: {
      type: "number",
      label: "How far a vault can move",
      default: 4,
      min: 1,
      max: 6,
      step: 1,
      hint: "Squares each way, for 2 energy.",
    },
    announceMoves: {
      type: "boolean",
      label: "Say how many vaults moved",
      default: true,
      hint: "Only the number, never whose or where.",
    },
    showThreats: {
      type: "boolean",
      label: "List the slopes that threaten each vault",
      default: false,
      hint: "Each student sees the slope from every rival's base to their own vaults. Off, they work it out.",
    },
    events: {
      type: "select",
      label: "Storms",
      default: "off",
      options: ["off", "random", "host"],
      optionLabels: { off: "None", random: "Every few volleys", host: "When I choose" },
      hint: "Announced before anyone plans. They reflect every line, or shift every vault.",
    },
    eventEvery: { type: "number", label: "Volleys between storms", default: 3, min: 1, max: 5, step: 1 },
    eventMirror: {
      type: "boolean",
      label: "Mirror storm",
      default: true,
      hint: "Lines reflect across the y-axis: slope m becomes −m.",
    },
    eventSwap: {
      type: "boolean",
      label: "Swap storm",
      default: true,
      hint: "Lines reflect across y = x: slope m becomes 1/m.",
    },
    eventDrift: {
      type: "boolean",
      label: "Drift",
      default: true,
      hint: "Every vault shifts by the same announced amount.",
    },
    eventPreview: {
      type: "boolean",
      label: "Show where a storm bends lines",
      default: false,
      hint: "While students plan. Off, they work it out and see it in the replay.",
    },
    equationBonus: {
      type: "boolean",
      label: "Bonus for writing the equation",
      default: true,
      hint: "Students may write their line's equation before the game shows it, for 1 extra. A wrong answer costs nothing.",
    },
    tutorial: {
      type: "boolean",
      label: "Start with the briefing",
      default: true,
      hint: "A short tutorial. Each student can skip it.",
    },
    timer: {
      type: "select",
      label: "Time to aim",
      default: "120",
      options: ["off", "60", "90", "120", "180"],
      optionLabels: { off: "No limit", "60": "1 minute", "90": "1½ minutes", "120": "2 minutes", "180": "3 minutes" },
      hint: "Nobody scores for being fast. When time runs out, lines lock as they are.",
    },
  },
  podSize: (config) => (config.ruleset === "fleet" ? FLEET_POD : meta.maxPlayersPerPod),
  hidesOption: (key, config) =>
    (config.ruleset === "fleet" ? CLASSIC_ONLY : FLEET_ONLY).includes(key) ||
    (config.events === "off" && EVENT_ONLY.includes(key)) ||
    (config.events !== "random" && key === "eventEvery"),

  init: (setup): AnyState => (setup.config.ruleset === "fleet" ? fleet.init(setup) : classic.init(setup)),

  // Each ruleset ignores the other's moves.
  reduce(s: AnyState, e: GameEvent<AnyAction>, ctx): GameStep<AnyState> {
    if (s.ruleset === "fleet")
      return e.type !== "action" || isFleet(e.action)
        ? fleet.reduce(s, e as GameEvent<FleetAction>, ctx)
        : { state: s };
    return e.type !== "action" || !isFleet(e.action) || e.action.type === "ready"
      ? classic.reduce(s, e as GameEvent<Classic.Action>, ctx)
      : { state: s };
  },
  parseAction: (raw): AnyAction | null => classic.parseAction(raw) ?? fleet.parseAction(raw),

  viewForPlayer: (s, id): AnyPlayerView =>
    s.ruleset === "fleet" ? fleet.viewForPlayer(s, id) : classic.viewForPlayer(s, id),
  viewForHost: (s): AnyHostView => (s.ruleset === "fleet" ? fleet.viewForHost(s) : classic.viewForHost(s)),

  phase: (s) => (s.ruleset === "fleet" ? fleet.phase(s) : classic.phase(s)),
  isFinished: (s) => (s.ruleset === "fleet" ? fleet.isFinished(s) : classic.isFinished(s)),
  scores: (s) => (s.ruleset === "fleet" ? fleet.scores(s) : classic.scores(s)),
  secretOf: (s, id): unknown => (s.ruleset === "fleet" ? fleet.secretOf(s, id) : classic.secretOf(s, id)),
  sharesSecrets: (s, owner, viewer) => s.ruleset === "fleet" && fleet.sameGroup(s, owner, viewer),
  botAction: (v, rng): AnyAction | null =>
    v.ruleset === "fleet" ? fleet.botAction(v, rng) : classic.botAction(v, rng),
  soloAction: (v, bot): AnyAction | null => (v.ruleset === "fleet" ? playFleet(v, bot) : playClassic(v, bot)),
});

/** "ready" belongs to both. */
const isFleet = (a: AnyAction): a is FleetAction => a.type === "hide" || a.type === "plan" || a.type === "ready";
