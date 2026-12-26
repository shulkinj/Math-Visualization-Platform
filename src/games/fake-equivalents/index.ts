/** Fake Equivalents: write a fake that looks equal, then find the one that is. The rules are in rules.ts. */
import { defineGame } from "../../multiplayer/game";
import { CATEGORIES, type Category } from "./bank";
import { botAction, SKILLS, type Skill } from "./bots";
import { readCustom } from "./custom";
import meta from "./meta";
import {
  choosePrompts,
  MAX_WAGER,
  newPlayer,
  parseAction,
  reduce,
  scores,
  startRound,
  withBots,
  type Action,
} from "./rules";
import { buildSchedule, spiceNeeds, spiceNotes, SPICES, timelineOf, type Spice } from "./schedule";
import { isTruths, type Phase, type State } from "./state";
import { viewForHost, viewForPlayer, type HostView, type PlayerView } from "./views";

const TIERS: Record<string, number[]> = { all: [1, 2, 3], "1": [1], "2": [2], "3": [3], "1-2": [1, 2], "2-3": [2, 3] };
const CATEGORY_LABELS: Record<Category, string> = {
  distribute: "Distributing",
  negatives: "Negatives",
  "like-terms": "Like terms",
  exponents: "Exponents",
  factor: "Factoring",
  squares: "Squares and products",
};
const categoryKeys = {
  distribute: "useDistribute",
  negatives: "useNegatives",
  "like-terms": "useLikeTerms",
  exponents: "useExponents",
  factor: "useFactor",
  squares: "useSquares",
} as const satisfies Record<Category, string>;
const topic = (c: Category) => ({ type: "boolean", label: CATEGORY_LABELS[c], default: true }) as const;

const LAST = 12;
const roundsFrom2 = Array.from({ length: LAST - 1 }, (_, i) => String(i + 2));

const LABELS: Record<Phase, string> = {
  intro: "New twist",
  stakes: "Before the final",
  show: "Get ready",
  write: "Write a fake",
  build: "Dealing the cards",
  vote: "Find the true one",
  reveal: "The reveal",
  proof: "The proof",
  scores: "Scores",
  debrief: "Look back",
  over: "Finished",
};

const TRUTHS_LABELS: Partial<Record<Phase, string>> = {
  write: "Write a true disguise",
  vote: "Find the imposter",
};

const CUSTOM = ["matchPoint", "constraints", "wagers", "truthsPlacement"];

/** Presets decide everything but the size of a bet. Custom shows each twist, and its details once it's on. */
function hidesSpice(
  key: string,
  c: { spice: Spice; matchPoint: boolean; constraints: boolean; wagers: boolean; truthsPlacement: string },
): boolean {
  const custom = c.spice === "custom";
  if (CUSTOM.includes(key)) return !custom;
  if (key === "matchPointStart") return !custom || !c.matchPoint;
  if (key === "constraintsStart") return !custom || !c.constraints;
  if (key === "twistRound") return !custom || c.truthsPlacement !== "twist";
  if (key === "wagersStart") return !custom || !c.wagers;
  if (key === "maxWager") return c.spice === "none" || (custom && !c.wagers && c.truthsPlacement !== "finale");
  return false;
}

export default defineGame({
  meta,
  config: {
    rounds: {
      type: "number",
      label: "Rounds",
      default: 6,
      min: 1,
      max: LAST,
      step: 1,
      hint: "The last one counts double.",
    },
    spice: {
      type: "select",
      label: "Spice",
      default: "none",
      options: SPICES,
      optionLabels: {
        none: "None: the plain game",
        mild: "Mild: Match-Point, then Wagers at the end",
        medium: "Medium: Mild, plus Constraint Cards",
        hot: "Hot: Medium, plus Two Truths and a Lie",
        custom: "Custom: choose each twist",
      },
      hint: "Adds twists as the game goes on, and explains each one when it arrives. For a class's first game with twists, try Mild.",
    },
    matchPoint: {
      type: "boolean",
      label: "Match-Point",
      default: false,
      hint: "A secret number where your fake should match the truth, for a bonus.",
    },
    matchPointStart: { type: "number", label: "Match-Point from round", default: 3, min: 2, max: LAST, step: 1 },
    constraints: {
      type: "boolean",
      label: "Constraint Cards",
      default: false,
      hint: "A secret rule for what you write, like “use a division”.",
    },
    constraintsStart: { type: "number", label: "Constraint Cards from round", default: 4, min: 2, max: LAST, step: 1 },
    truthsPlacement: {
      type: "select",
      label: "Two Truths and a Lie",
      default: "off",
      options: ["off", "twist", "finale", "mode"],
      optionLabels: {
        off: "Off",
        twist: "One round of it",
        finale: "The final round, with wagers",
        mode: "Every round",
      },
      hint: "Everyone writes something true, and one card has been tampered with.",
    },
    twistRound: { type: "number", label: "Two Truths in round", default: 5, min: 2, max: LAST, step: 1 },
    wagers: { type: "boolean", label: "Wagers", default: false, hint: "Bet chips on your vote." },
    wagersStart: {
      type: "select",
      label: "Wagers from",
      default: "final",
      options: ["final", ...roundsFrom2],
      optionLabels: { final: "The final round", ...Object.fromEntries(roundsFrom2.map((r) => [r, `Round ${r}`])) },
    },
    maxWager: { type: "number", label: "Most chips on one vote", default: 3, min: 1, max: MAX_WAGER, step: 1 },
    tiers: {
      type: "select",
      label: "Difficulty",
      default: "all",
      options: ["all", "1", "1-2", "2", "2-3", "3"],
      optionLabels: {
        all: "Easy to hard",
        "1": "Easy",
        "1-2": "Easy and medium",
        "2": "Medium",
        "2-3": "Medium and hard",
        "3": "Hard",
      },
    },
    topics: {
      type: "select",
      label: "Topics",
      default: "all",
      options: ["all", "choose"],
      optionLabels: { all: "All of them", choose: "Choose…" },
    },
    useDistribute: topic("distribute"),
    useNegatives: topic("negatives"),
    useLikeTerms: topic("like-terms"),
    useExponents: topic("exponents"),
    useFactor: topic("factor"),
    useSquares: topic("squares"),
    customPrompts: {
      type: "text",
      label: "Your own prompts",
      default: "",
      hint: "expression = answer | a mistake | another mistake ; next prompt. Mistakes are optional. The class can see this if you're projecting.",
    },
    podSize: {
      type: "number",
      label: "Biggest voting group",
      default: 6,
      min: 4,
      max: 8,
      step: 1,
      hint: "Each group votes on its own fakes.",
    },
    writeSeconds: { type: "number", label: "Most time to write (seconds)", default: 90, min: 30, max: 300, step: 15 },
    voteSeconds: { type: "number", label: "Most time to vote (seconds)", default: 45, min: 15, max: 180, step: 15 },
    testsPerRound: {
      type: "number",
      label: "Number tests each round",
      default: 2,
      min: 0,
      max: 5,
      step: 1,
      hint: "While voting, students can see every card's value at a number they pick.",
    },
    houseFakes: {
      type: "select",
      label: "The game's own fakes",
      default: "fill",
      options: ["fill", "off"],
      optionLabels: { fill: "Add some if there are too few", off: "Never" },
    },
    minOptions: { type: "number", label: "Fewest cards", default: 4, min: 3, max: 6, step: 1 },
    maxOptions: { type: "number", label: "Most cards", default: 8, min: 4, max: 9, step: 1 },
    hints: {
      type: "select",
      label: "Hints",
      default: "off",
      options: ["off", "generic"],
      optionLabels: { off: "Off", generic: "A question to think about while writing" },
    },
    autoAdvance: {
      type: "boolean",
      label: "Run the reveal by itself",
      default: false,
      hint: "Off, you press a button for each card.",
    },
    practice: { type: "boolean", label: "Practice with bots", default: false, hint: "Try the game without a class." },
    bots: { type: "number", label: "Bots", default: 7, min: 1, max: 12, step: 1 },
    botSkill: {
      type: "select",
      label: "Bots' skill",
      default: "mixed",
      options: ["mixed", ...SKILLS],
      optionLabels: { mixed: "A mix", novice: "Novice", average: "Average", sharp: "Sharp" },
    },
  },
  podSize: () => meta.maxPlayersPerPod,
  hidesOption: (key, config) =>
    (config.topics === "all" && (Object.values(categoryKeys) as string[]).includes(key)) ||
    (config.houseFakes === "off" && key === "minOptions") ||
    (!config.practice && (key === "bots" || key === "botSkill")) ||
    hidesSpice(key, config),
  problemWith(key, option, { rounds }) {
    const least = key === "spice" ? spiceNeeds(option as Spice, rounds) : null;
    return least === null ? null : `needs ${least} rounds`;
  },
  timeline: (config) => timelineOf(config),
  setupNotes(config, players) {
    const { prompts, problems } = readCustom(config.customPrompts);
    const total = players + (config.practice ? config.bots : 0);
    return [
      ...problems,
      ...spiceNotes(config),
      ...(prompts.length ? [`${prompts.length} of your own prompts will be played first.`] : []),
      ...(total < 3 ? ["It works best with 3 or more. With fewer, the game adds its own fakes."] : []),
    ];
  },

  init({ config, players, now, rng }): State {
    const chosen = CATEGORIES.filter((c) => config.topics === "all" || config[categoryKeys[c]]);
    const { rounds } = config;
    const prompts = choosePrompts(
      rounds,
      TIERS[config.tiers],
      chosen.length ? chosen : CATEGORIES,
      readCustom(config.customPrompts).prompts,
      rng,
    );
    const seed = Math.floor(rng() * 2 ** 32);
    const skill = config.botSkill === "mixed" ? undefined : (config.botSkill as Skill);
    const state: State = {
      settings: {
        rounds,
        writeMs: config.writeSeconds * 1000,
        voteMs: config.voteSeconds * 1000,
        podSize: config.podSize,
        houseFakes: config.houseFakes === "fill",
        minOptions: config.minOptions,
        maxOptions: config.maxOptions,
        tests: config.testsPerRound,
        hints: config.hints === "generic",
        autoAdvance: config.autoAdvance,
        maxWager: config.maxWager,
      },
      phase: "show",
      endsAt: null,
      round: 1,
      prompts,
      players: withBots(
        players.map((p, i) => newPlayer(p, i, 1)),
        config.practice ? config.bots : 0,
        seed,
        skill,
      ),
      entries: {},
      pods: [],
      ballots: {},
      beat: 0,
      gains: {},
      history: [],
      calm: false,
      plan: buildSchedule(config),
      seed,
      wake: {},
    };
    return startRound(state, 1, now);
  },

  reduce,
  parseAction,
  viewForPlayer: (s: State, id): PlayerView => viewForPlayer(s, id),
  viewForHost: (s: State): HostView => viewForHost(s),
  phase: (s) => ({
    label: (isTruths(s) && TRUTHS_LABELS[s.phase]) || LABELS[s.phase],
    endsAt: s.endsAt,
    choosing: s.phase === "write" || s.phase === "vote",
  }),
  isFinished: (s) => s.phase === "over",
  scores,

  /**
   * Until the cards are dealt, what someone wrote is theirs alone. After that the words are on the table. Challenges
   * and bets stay secret until the reveal.
   */
  secretOf(s, id) {
    const { fake = null, rejected = null, challenge } = s.entries[id] ?? {};
    const { wager } = s.ballots[id] ?? {};
    const hidden = [
      ...(challenge ? [challenge] : []),
      ...(wager === undefined ? [] : [{ wager: { chips: wager, max: s.settings.maxWager } }]),
    ];
    if (s.phase === "intro" || s.phase === "show" || s.phase === "vote") return hidden;
    if (s.phase !== "write" && s.phase !== "build") return null;
    // A very short fake, like "7", could turn up anywhere, so those are looked for by name.
    return [...(fake ? [fake.length > 2 ? fake : { fake }] : []), ...(rejected ? [{ rejected }] : []), ...hidden];
  },
  botAction: (v: PlayerView, rng): Action | null => botAction(v, rng),
});
