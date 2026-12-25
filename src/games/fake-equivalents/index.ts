/** Fake Equivalents: write a fake that looks equal, then find the one that is. The rules are in rules.ts. */
import { defineGame } from "../../multiplayer/game";
import { CATEGORIES, type Category } from "./bank";
import { botAction } from "./bots";
import { readCustom } from "./custom";
import meta from "./meta";
import { choosePrompts, newPlayer, parseAction, reduce, scores, startRound, withBots, type Action } from "./rules";
import type { Phase, State } from "./state";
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

const LABELS: Record<Phase, string> = {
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

export default defineGame({
  meta,
  config: {
    rounds: {
      type: "number",
      label: "Rounds",
      default: 6,
      min: 1,
      max: 12,
      step: 1,
      hint: "The last one counts double.",
    },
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
  },
  podSize: () => meta.maxPlayersPerPod,
  hidesOption: (key, config) =>
    (config.topics === "all" && (Object.values(categoryKeys) as string[]).includes(key)) ||
    (config.houseFakes === "off" && key === "minOptions") ||
    (!config.practice && key === "bots"),
  setupNotes(config, players) {
    const { prompts, problems } = readCustom(config.customPrompts);
    const total = players + (config.practice ? config.bots : 0);
    return [
      ...problems,
      ...(prompts.length ? [`${prompts.length} of your own prompts will be played first.`] : []),
      ...(total < 3 ? ["It works best with 3 or more. With fewer, the game adds its own fakes."] : []),
    ];
  },

  init({ config, players, now, rng }): State {
    const chosen = CATEGORIES.filter((c) => config.topics === "all" || config[categoryKeys[c]]);
    const { rounds } = config;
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
      },
      phase: "show",
      endsAt: null,
      round: 1,
      prompts: choosePrompts(
        rounds,
        TIERS[config.tiers],
        chosen.length ? chosen : CATEGORIES,
        readCustom(config.customPrompts).prompts,
        rng,
      ),
      players: withBots(
        players.map((p, i) => newPlayer(p, i, 1)),
        config.practice ? config.bots : 0,
      ),
      entries: {},
      pods: [],
      ballots: {},
      beat: 0,
      gains: {},
      history: [],
      calm: false,
    };
    return startRound(state, 1, now);
  },

  reduce,
  parseAction,
  viewForPlayer: (s: State, id): PlayerView => viewForPlayer(s, id),
  viewForHost: (s: State): HostView => viewForHost(s),
  phase: (s) => ({ label: LABELS[s.phase], endsAt: s.endsAt }),
  isFinished: (s) => s.phase === "over",
  scores,

  /** Until the cards are dealt, what someone wrote is theirs alone. After that the words are on the table. */
  secretOf(s, id) {
    const { fake = null, rejected = null } = s.entries[id] ?? {};
    if (s.phase !== "write" && s.phase !== "build") return null;
    // A very short fake, like "7", could turn up anywhere, so those are looked for by name.
    return [...(fake ? [fake.length > 2 ? fake : { fake }] : []), ...(rejected ? [{ rejected }] : [])];
  },
  botAction: (v: PlayerView, rng): Action | null => botAction(v, rng),
});
