/** Life Wars: Conway's Game of Life, with colors that compete. The rules are in rules.ts. */
import { defineGame } from "../../multiplayer/game";
import { packZone } from "../../core/life";
import { playBot } from "./bots";
import meta from "./meta";
import { deal, formGroups, MAX_CELLS, parseAction, reduce, scores, startIntro, type Action } from "./rules";
import { isLocked, playerOf, type Phase, type State } from "./state";
import { packPlacement, viewForHost, viewForPlayer, type HostView, type PlayerView } from "./views";

const LABELS: Record<Phase, string> = {
  intro: "How Life works",
  place: "Place your cells",
  run: "The board runs",
  review: "Look back",
  final: "Final scores",
  over: "Finished",
};

export default defineGame({
  meta,
  config: {
    rounds: { type: "number", label: "Rounds", default: 4, min: 1, max: 8, step: 1 },
    generations: {
      type: "select",
      label: "Generations",
      default: "30",
      options: ["20", "30", "50"],
      hint: "How long the board runs each round. With more, zones affect each other more.",
    },
    // Not "teams", which is the lobby's own setting.
    colors: {
      type: "select",
      label: "Colors",
      default: "auto",
      options: ["auto", "off", "2", "3", "4", "5", "6"],
      optionLabels: { auto: "4 teams if there are 8 or more players", off: "One for each player", "2": "2 teams", "3": "3 teams", "4": "4 teams", "5": "5 teams", "6": "6 teams" }, // prettier-ignore
      hint: "With a class, a choice under Teams is used instead of this.",
    },
    cells: { type: "number", label: "Cells to place", default: 8, min: 5, max: MAX_CELLS, step: 1 },
    wild: {
      type: "number",
      label: "Wild cells",
      default: 3,
      min: 0,
      max: 5,
      step: 1,
      hint: "Live cells that belong to nobody, in the same places in every zone. They change each round, so nobody can win with a pattern they memorized.",
    },
    tests: {
      type: "select",
      label: "Test runs each round",
      default: "10",
      options: ["5", "10", "20", "unlimited"],
      optionLabels: { "5": "5", "10": "10", "20": "20", unlimited: "As many as they like" },
      hint: "Students can privately run their own zone before they lock in.",
    },
    placeSeconds: {
      type: "number",
      label: "Most time to place (seconds)",
      default: 90,
      min: 30,
      max: 240,
      step: 15,
      hint: "Nobody scores for being fast. When time runs out, cells count as they are.",
    },
    autoAdvance: {
      type: "boolean",
      label: "Start each round by itself",
      default: false,
      hint: "Off, you press a button after looking back at the run together. On, it starts once every student is ready.",
    },
  },

  init({ config, players, now, rng }): State {
    const state: State = {
      settings: {
        rounds: config.rounds,
        generations: Number(config.generations),
        cells: config.cells,
        wild: config.wild,
        tests: config.tests === "unlimited" ? null : Number(config.tests),
        placeMs: config.placeSeconds * 1000,
        autoAdvance: config.autoAdvance,
      },
      phase: "intro",
      endsAt: null,
      round: 1,
      ...formGroups(players, config.colors),
      cols: 2,
      rows: 2,
      places: [],
      wild: packZone([]),
      placed: {},
      ready: [],
      last: null,
      seed: Math.floor(rng() * 2 ** 32),
    };
    return startIntro(deal(state, 1), now);
  },

  reduce,
  parseAction,
  sendsChanges: true,
  viewForPlayer: (s: State, id): PlayerView => viewForPlayer(s, id),
  viewForHost: (s: State): HostView => viewForHost(s),
  phase: (s) => ({ label: LABELS[s.phase], endsAt: s.endsAt, choosing: s.phase !== "run" }),
  isFinished: (s) => s.phase === "over",
  scores,
  /** The placement, exactly as it would look in a message. */
  secretOf(s, id) {
    const p = playerOf(s, id);
    const mine = s.placed[id];
    return p && mine && s.phase === "place" ? packPlacement(p.seat, mine.cells) : null;
  },
  sharesSecrets: (s, owner, viewer) => playerOf(s, owner)?.group === playerOf(s, viewer)?.group && isLocked(s, owner),
  botAction: (v: PlayerView, rng): Action | null => playBot(v, "easy", rng),
  soloAction: (v: PlayerView, { level, rng }): Action | null => playBot(v, level, rng),
});
