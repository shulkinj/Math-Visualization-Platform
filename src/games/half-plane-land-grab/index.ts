/** Half-Plane Land Grab: claim land with an inequality. The rules are in rules.ts. */
import { defineGame } from "../../multiplayer/game";
import { botAction, botOf, SKILLS, type Skill } from "./bots";
import { halfFor, packClaim, roomyHalfFor, roundsOfLand } from "./map";
import meta from "./meta";
import {
  botNamed,
  formGroups,
  MAX_BOTS,
  MAX_SEATS,
  parseAction,
  reduce,
  scores,
  startRound,
  type Action,
} from "./rules";
import { buildSchedule, spiceNeeds, spiceNotes, SPICES, timelineOf, type Spice } from "./schedule";
import { makeMap } from "./setup";
import { isLocked, playerOf, type Phase, type State } from "./state";
import { viewForHost, viewForPlayer, type HostView, type PlayerView } from "./views";

const LAST = 12;
/** The biggest board when the class is split up. */
const POD = 8;

const LABELS: Record<Phase, string> = {
  intro: "Something new",
  plan: "Plan your claim",
  resolve: "The land grab",
  review: "Look at the map",
  final: "Final map",
  over: "Finished",
};

const sizeOf = (c: { mapSize: string; rounds: number; reach: number }, players: number) =>
  c.mapSize === "roomy" ? roomyHalfFor(players, c.rounds, c.reach) : halfFor(players);

const CUSTOM = ["zones", "wedge"];

export default defineGame({
  meta,
  config: {
    rounds: { type: "number", label: "Rounds", default: 8, min: 2, max: LAST, step: 1 },
    ramp: {
      type: "boolean",
      label: "Start simple",
      default: true,
      hint: "Round 1 has easy slopes and solid lines, round 2 adds dashed lines, and round 3 opens every slope.",
    },
    spice: {
      type: "select",
      label: "Spice",
      default: "none",
      options: SPICES,
      optionLabels: {
        none: "None: the plain game",
        mild: "Mild: floods and booms from halfway",
        hot: "Hot: Mild, plus bands and two-fence claims",
        custom: "Custom: choose each twist",
      },
      hint: "Adds twists as the game goes on, and explains each one when it arrives.",
    },
    zones: {
      type: "boolean",
      label: "Zones",
      default: false,
      hint: "Each round, an inequality marks land that's flooded, or worth 2 more.",
    },
    zonesStart: { type: "number", label: "Zones from round", default: 4, min: 2, max: LAST, step: 1 },
    bands: {
      type: "boolean",
      label: "Some zones are bands",
      default: false,
      hint: "Two inequalities at once, such as x − 3 ≤ y ≤ x + 3.",
    },
    wedge: { type: "boolean", label: "Wedges", default: false, hint: "A claim may use two fences." },
    wedgeStart: { type: "number", label: "Wedges from round", default: 6, min: 2, max: LAST, step: 1 },
    arenaMode: {
      type: "select",
      label: "Map",
      default: "arena",
      options: ["arena", "pods"],
      optionLabels: { arena: "One for the whole class", pods: `Boards of up to ${POD}` },
    },
    teamSize: {
      type: "select",
      label: "Make teams of",
      default: "off",
      options: ["off", "2", "3", "4", "5", "6"],
      optionLabels: { off: "Don't", "2": "2", "3": "3", "4": "4", "5": "5", "6": "6" },
      hint: "Teammates share land and never compete. Bots join teams too. If you choose a number of teams below, that's used instead.",
    },
    reach: {
      type: "number",
      label: "Reach",
      default: 6,
      min: 3,
      max: 8,
      step: 1,
      hint: "How far a claim goes from the point it starts at. A smaller reach makes the land last longer.",
    },
    mapSize: {
      type: "select",
      label: "Map size",
      default: "standard",
      options: ["standard", "roomy"],
      optionLabels: { standard: "Standard: crowded from the start", roomy: "Roomy: land for more rounds" },
    },
    underdogReach: {
      type: "boolean",
      label: "Help those behind",
      default: true,
      hint: "Anyone with at most half the leader's land gets 1 more reach.",
    },
    contestHeat: {
      type: "boolean",
      label: "Show where rivals can reach",
      default: true,
      hint: "Faint hatching on free land that others could claim too.",
    },
    zoneDisplay: {
      type: "select",
      label: "Zones on students' maps",
      default: "shaded",
      options: ["shaded", "text only"],
      optionLabels: { shaded: "Shaded", "text only": "Only the inequality, to read for themselves" },
    },
    claimSeconds: {
      type: "number",
      label: "Most time to plan (seconds)",
      default: 75,
      min: 30,
      max: 240,
      step: 15,
      hint: "Nobody scores for being fast. When time runs out, claims count as they are.",
    },
    autoAdvance: {
      type: "boolean",
      label: "Start each round by itself",
      default: false,
      hint: "Off, you press a button after looking at the map together.",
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
  podSize: (config) => (config.arenaMode === "pods" ? POD : meta.maxPlayersPerPod),
  hidesOption: (key, c) =>
    (CUSTOM.includes(key) && c.spice !== "custom") ||
    (["zonesStart", "bands"].includes(key) && !(c.spice === "custom" && c.zones)) ||
    (key === "wedgeStart" && !(c.spice === "custom" && c.wedge)) ||
    (key === "zoneDisplay" && (c.spice === "none" || (c.spice === "custom" && !c.zones))) ||
    (!c.practice && (key === "bots" || key === "botSkill")),
  problemWith(key, option, { rounds }) {
    const least = key === "spice" ? spiceNeeds(option as Spice, rounds) : null;
    return least === null ? null : `needs ${least} rounds`;
  },
  timeline: (config) => timelineOf(config),
  setupNotes(config, players) {
    const total = players + (config.practice ? config.bots : 0);
    // Before anyone has joined, there's no telling how crowded it will be.
    const each = config.arenaMode === "pods" ? Math.min(POD, total) : total;
    const lasts = Number.isFinite(each) && each > 1 ? roundsOfLand(each, sizeOf(config, each), config.reach) : null;
    return [
      ...spiceNotes(config),
      ...(lasts !== null && lasts < config.rounds / 2
        ? [
            `With ${each} players, most of the land could be gone after about ${lasts === 1 ? "1 round" : `${lasts} rounds`} of ${config.rounds}. For a longer land grab, choose a roomy map, less reach, or fewer rounds.`,
          ]
        : []),
      ...(total < 2 ? ["There's nobody to compete with yet. Turn on Practice with bots to try it alone."] : []),
    ];
  },

  init({ config, players, now, rng }): State {
    const seed = Math.floor(rng() * 2 ** 32);
    const count = config.practice ? Math.min(config.bots, MAX_SEATS - players.length) : 0;
    const bots = Array.from({ length: Math.max(0, count) }, (_, i) => ({
      ...botNamed(i),
      bot: true as const,
      skill: config.botSkill === "mixed" ? botOf(i, seed).skill : (config.botSkill as Skill),
    }));
    const formed = formGroups([...players, ...bots], config.teamSize === "off" ? 0 : Number(config.teamSize), config.reach); // prettier-ignore
    const half = sizeOf(config, formed.players.length);
    const map = makeMap(half, formed.players, formed.groups, rng);
    const state: State = {
      settings: {
        rounds: config.rounds,
        reach: config.reach,
        underdog: config.underdogReach,
        heat: config.contestHeat,
        zoneText: config.zoneDisplay === "text only",
        claimMs: config.claimSeconds * 1000,
        autoAdvance: config.autoAdvance,
      },
      phase: "intro",
      endsAt: null,
      round: 1,
      plan: buildSchedule(config),
      half,
      ...map,
      claims: {},
      zone: null,
      last: null,
      typical: null,
      beat: 0,
      calm: false,
      seed,
      wake: {},
    };
    return startRound(state, 1, now);
  },

  reduce,
  parseAction,
  sendsChanges: true,
  viewForPlayer: (s: State, id): PlayerView => viewForPlayer(s, id),
  viewForHost: (s: State): HostView => viewForHost(s),
  phase: (s) => ({ label: LABELS[s.phase], endsAt: s.endsAt, choosing: s.phase === "plan" }),
  isFinished: (s) => s.phase === "over",
  scores,
  /** A claim, exactly as it would look in a message. */
  secretOf(s, id) {
    const p = playerOf(s, id);
    const c = s.claims[id];
    return p && c && s.phase === "plan" ? packClaim(p.seat, c) : null;
  },
  sharesSecrets: (s, owner, viewer) => playerOf(s, owner)?.group === playerOf(s, viewer)?.group && isLocked(s, owner),
  botAction: (v: PlayerView, rng): Action | null => botAction(v, rng),
});
