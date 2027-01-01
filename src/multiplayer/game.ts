/** The contract every game in src/games/ fills in. See docs/MULTIPLAYER.md for a walkthrough. */
import type { ComponentType } from "react";
import type { TopicName } from "../core/topics";
import type { ParamSchema, ParamValues } from "../core/types";

export interface GameMeta {
  /** Must equal the folder name. Used in URLs. */
  id: string;
  title: string;
  blurb: string;
  /** Where it goes on the Play page, which has the same subjects as Learn and Practice (core/topics.ts). */
  subject: TopicName;
  /** What it's about, in a few words. */
  topic: string;
  minPlayers: number;
  /** The platform splits the class into pods of up to this many. Each pod plays its own copy of the game. */
  maxPlayersPerPod: number;
  estimatedMinutes: number;
  /** The teacher may split the class into teams. Each player's `teamId` is then their team's name. */
  supportsTeams?: boolean;
  /** Set this to let one person play, against bots or alone, with no room or server. Best along with `soloAction`. */
  solo?: SoloSetup;
  /** Discussion questions the teacher can put on the screen. */
  debriefPrompts: string[];
}

export interface SoloSetup {
  /** How many bots to suggest. 0 for a game that one person plays with no bots at all, such as a puzzle. */
  bots: number;
  /** Options to show up front. The others are folded away. */
  show?: string[];
  /** Options that start out different from a class game. */
  config?: Record<string, unknown>;
  /** Choices of a select option that need a teacher. */
  leaveOut?: Record<string, string[]>;
}

export type BotLevel = "easy" | "medium" | "hard";

export interface GamePlayer {
  id: string;
  name: string;
  /** Set only when the class plays in teams. Players without one play for themselves. */
  teamId?: string;
}

export type HostCommand = "pause" | "resume" | "skip" | "end";

export type GameEvent<Action> =
  | { type: "action"; playerId: string; action: Action }
  /** While paused, the platform holds back actions and ticks and stops the clock, so most games ignore pause. */
  | { type: "host"; command: HostCommand }
  /** Something the teacher chose on the game's own HostScreen. The game checks it, and may ignore it. */
  | { type: "host"; command: "choose"; choice: unknown }
  /** `back` means they were here before: the same seat after a refresh or lost Wi-Fi. */
  | { type: "join"; player: GamePlayer; back: boolean }
  /** `gone` means for good. Otherwise they only lost their connection and may be back. */
  | { type: "leave"; playerId: string; gone: boolean }
  /** Sent a few times a second while the game runs, for deadlines. */
  | { type: "tick" };

export interface GameContext {
  /** The game clock in milliseconds. It stops while the game is paused. Never use Date.now() in a game. */
  now: number;
  /** Seeded random numbers. The same seed and events always give the same game. Never use Math.random(). */
  rng: () => number;
}

/** Something to tell players once, such as "Nobody hit anything!" Keep it safe for everyone it's sent to. */
export interface GameEffect {
  type: "note";
  to: string | "all";
  text: string;
}

export interface GameStep<State> {
  state: State;
  effects?: GameEffect[];
}

export interface TimelineStep {
  label: string;
  /** `fresh` marks something that wasn't in the steps before. */
  chips: { text: string; fresh?: boolean }[];
}

export interface PhaseInfo {
  /** Shown to the teacher and students, e.g. "Choose your line". */
  label: string;
  /** Game-clock time when the phase ends by itself, or null for no limit. A generous cap, never a race. */
  endsAt: number | null;
  /** Set while players are choosing. Someone practicing alone can skip ahead in every other phase. */
  choosing?: boolean;
}

/**
 * A game with an on/off option called `practice` brings its own bots. With it on, one person can play in the
 * teacher's tab, with no room. If it also has an option called `autoAdvance`, that's turned on, so the game runs itself.
 */
export const isPractice = (config: ParamSchema, values: Record<string, unknown>) =>
  config.practice?.type === "boolean" && values.practice === true;

/**
 * A game's rules. Everything here is pure: no Date.now(), Math.random(), timers, network or DOM.
 * State must survive JSON, because it is saved so the teacher can refresh the page.
 */
export interface GameDefinition<
  S extends ParamSchema = ParamSchema,
  State = unknown,
  Action = unknown,
  PlayerView = unknown,
  HostView = unknown,
> {
  meta: GameMeta;
  /** Options the teacher sets before the game, in the same form as a visualization's params. */
  config: S;
  /** The largest pod for these options, if it isn't always `meta.maxPlayersPerPod`. */
  podSize?(config: ParamValues<S>): number;
  /** Hide an option that does nothing with the other options set as they are. */
  hidesOption?(key: string, config: ParamValues<S>): boolean;
  /** Why this choice of a select option won't work with the other options, in a few words, or null if it will. */
  problemWith?(key: string, option: string, config: ParamValues<S>): string | null;
  /** The game round by round, to show the teacher what these options will do. Empty for nothing to show. */
  timeline?(config: ParamValues<S>): TimelineStep[];
  /** Things to tell the teacher before starting, such as an option that can't be used as typed. */
  setupNotes?(config: ParamValues<S>, players: number): string[];
  init(setup: { config: ParamValues<S>; players: GamePlayer[] } & GameContext): State;
  /** Return the same `state` object when nothing changed, so nothing is sent. */
  reduce(state: State, event: GameEvent<Action>, ctx: GameContext): GameStep<State>;
  /** Turn an untrusted message from a student's browser into an action, or null to ignore it. */
  parseAction(raw: unknown): Action | null;
  /** Everything this student may know, and nothing more. This is all their browser ever receives. */
  viewForPlayer(state: State, playerId: string): PlayerView;
  /** For big views, such as a whole map: after the first, send each student only the fields that changed. */
  sendsChanges?: boolean;
  /** What the projector shows. The class can see it, so it must not give away hidden choices. */
  viewForHost(state: State): HostView;
  /**
   * What's going on, and when it ends by itself. `playerId` is set when it's for one student, whose turn may have its
   * own clock. Without it, it's for the projector.
   */
  phase(state: State, playerId?: string): PhaseInfo;
  isFinished(state: State): boolean;
  /** Points by player id. */
  scores(state: State): Record<string, number>;
  /**
   * What this player knows that others mustn't see yet, or null. Return an array to list several secrets.
   * The simulator checks that none of them turns up in anyone else's messages or on the projector.
   */
  secretOf(state: State, playerId: string): unknown;
  /** May `viewer` see `owner`'s secrets? For teammates. Leave it out if nobody may. */
  sharesSecrets?(state: State, owner: string, viewer: string): boolean;
  /** A random legal move for the simulator, or null to wait. It sees only what a student would. */
  botAction(view: PlayerView, rng: () => number): Action | null;
  /**
   * How a bot plays against a person, or null to wait. Like `botAction`, but it should play sensibly and fit its
   * level. It gets a student's view and nothing else, so it can't cheat. Without this, solo bots use `botAction`.
   */
  soloAction?(view: PlayerView, bot: { me: string; level: BotLevel; rng: () => number }): Action | null;
  /**
   * For games where students write something: the text in this action, or null. The platform filters it and
   * holds the action until the teacher approves it, so `reduce` never sees unapproved text.
   */
  studentText?(action: Action): string | null;
}

// The platform runs games with different types side by side.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyGame = GameDefinition<any, any, any, any, any>;

export interface HostScreenProps<HostView> {
  view: HostView;
  /** Send the teacher's choice to every board, as a "choose" command. Missing once the game is over. */
  choose?: (choice: unknown) => void;
  /** Milliseconds left in the phase, or null for no limit. Missing once the game is over. */
  remaining?: () => number | null;
  /** The game clock right now, for a screen that counts down to several things. Missing once the game is over. */
  clock?: () => number;
}

export interface PlayerScreenProps<PlayerView, Action> {
  view: PlayerView;
  /** This student's own player id. */
  me: string;
  act: (action: Action) => void;
  paused: boolean;
}

export type AnyHostScreen = ComponentType<HostScreenProps<unknown>>;
export type AnyPlayerScreen = ComponentType<PlayerScreenProps<unknown, unknown>>;

export const defineGameMeta = (meta: GameMeta): GameMeta => meta;

/** The largest pod a game allows with these options. */
export const maxPodSize = (game: AnyGame, config: Record<string, unknown>): number =>
  game.podSize?.(config as never) ?? game.meta.maxPlayersPerPod;

/** Declare a game. Use it as the default export of src/games/<id>/index.ts. */
export function defineGame<const S extends ParamSchema, State, Action, PlayerView, HostView>(
  game: GameDefinition<S, State, Action, PlayerView, HostView>,
): GameDefinition<S, State, Action, PlayerView, HostView> {
  const { minPlayers: min, maxPlayersPerPod: max } = game.meta;
  // Splitting evenly can leave pods of half the maximum, so those must still be big enough to play.
  if (min < 1 || max < 2 * min - 1)
    throw new RangeError(`${game.meta.id}: maxPlayersPerPod must be at least 2 × minPlayers - 1`);
  return game;
}
