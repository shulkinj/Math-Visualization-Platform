/**
 * The game, as run in the teacher's browser. It owns the players, pods and game states, checks everything
 * students send, and sends each student only their own view. No React and no DOM, so the simulator and the
 * tests run exactly this code.
 */
import { hashString, mulberry32, shuffle, streamFor } from "../core/math";
import type { ParamSchema } from "../core/types";
import { resolveParams } from "../core/params";
import { BotCrew, bringsBots, NO_BOTS, withBots, type Bots } from "./bots";
import { maxPodSize, type AnyGame, type GameEffect, type GameEvent, type GamePlayer, type PhaseInfo } from "./game";
import type { PlayerState, ToHost, ToPlayer } from "./messages";
import { sameName, type NameResult } from "../core/nickname";
import type { NicknamePass } from "../core/nickname";
import { isClean } from "../core/wordFilter";
import { botNames, checkName, type NameMode } from "./names";
import { shareBots, splitIntoPods } from "./pods";
import { isTooBig, randomId, TokenBucket, type ByeReason } from "./protocol";
import type { HostTransport, KeyValue } from "./transport";
import { diffView } from "./viewDelta";

export interface RoomPlayer {
  id: string;
  /** Null until they have chosen one. */
  name: string | null;
  online: boolean;
  nameProblem?: string;
}

interface Pod {
  /** Counting from 1. */
  id: number;
  players: string[];
  /** The platform's bots here. A game's own are only in its state. */
  bots?: { id: string; name: string }[];
  state: unknown;
  /** Counts changes. Together with the seed it gives each step its own random numbers. */
  step: number;
}

interface RunningGame {
  id: string;
  title: string;
  config: Record<string, unknown>;
  seed: number;
  /** How many were asked for, and how good. Missing in a room saved before every game could have them. */
  bots?: Bots;
  pods: Pod[];
  /** Who is on which team, if the class plays in teams. */
  teams?: { names: string[]; of: Record<string, string> };
}

/** Used in this order, so three teams are always the first three. */
export const TEAM_NAMES = ["Comets", "Foxes", "Owls", "Rockets", "Tigers", "Whales", "Hawks", "Wolves"];

export interface Standing {
  id: string;
  name: string;
  score: number;
  pod: number;
  /** 1 for first. Ties share a place. */
  place: number;
}

export interface HeldText {
  id: string;
  playerId: string;
  name: string;
  text: string;
}

export type HostStage = "lobby" | "play" | "end";

/** What is saved in the teacher's browser, to survive a refresh. */
export interface HostSnapshot {
  v: 1;
  savedAt: number;
  code: string;
  key: string;
  stage: HostStage;
  nameMode: NameMode;
  players: [id: string, name: string | null][];
  game: RunningGame | null;
  clock: number;
  paused: boolean;
  showLeaderboard: boolean;
}

export interface HostOptions {
  transport: HostTransport;
  nameMode?: NameMode;
  /** Nicknames the teacher has approved. Asked for each time, so one approved in the lobby works at once. */
  approved?: () => NicknamePass[];
  /** Where to keep the snapshot. Leave out to keep none. */
  storage?: KeyValue | null;
  now?: () => number;
  /** For repeatable games in tests. */
  seed?: number;
  /** Called with every state just before it is sent. The simulator uses it to look for leaks. */
  onSend?: (playerId: string, message: ToPlayer) => void;
}

export const SNAPSHOT_KEY = "mvp.hostRoom";

const TICK_MS = 250;
/** Changes within this long go out as one message. */
const FLUSH_MS = 30;
const SAVE_MS = 300;
/** Stay well under the relay's allowance for hosts. */
const SEND_RATE = { perSecond: 150, burst: 300 };
const MAX_HELD_PER_PLAYER = 3;

export class HostSession {
  readonly transport: HostTransport;
  stage: HostStage = "lobby";
  nameMode: NameMode;
  readonly players = new Map<string, RoomPlayer>();
  game: RunningGame | null = null;
  paused = false;
  showLeaderboard = false;
  debrief: string | null = null;
  /** Text waiting for the teacher to approve it. */
  held: HeldText[] = [];
  link: "online" | "reconnecting" = "online";
  /** Set when the room is over. */
  ended: ByeReason | "lost" | null = null;

  private def: AnyGame | null = null;
  private crew: BotCrew | null = null;
  private readonly now: () => number;
  private readonly storage: KeyValue | null;
  private readonly fixedSeed: number | undefined;
  private readonly approved: () => NicknamePass[];
  private readonly onSend: HostOptions["onSend"];
  private readonly heldActions = new Map<string, unknown>();
  private readonly lastSent = new Map<string, string>();
  /** The last view each student was sent, for games that send only changes. */
  private readonly lastView = new Map<string, { n: number; view: Record<string, unknown> }>();
  private readonly bucket: TokenBucket;
  private readonly listeners = new Set<() => void>();
  private readonly timers: { tick?: Timer; flush?: Timer; save?: Timer } = {};
  /** The game clock: `clockBase` plus the time since `clockFrom`, which is null while stopped. */
  private clockBase = 0;
  private clockFrom: number | null = null;
  private version = 0;
  private closed = false;

  constructor(options: HostOptions) {
    this.transport = options.transport;
    this.nameMode = options.nameMode ?? "generated";
    this.approved = options.approved ?? (() => []);
    this.now = options.now ?? Date.now;
    this.storage = options.storage ?? null;
    this.fixedSeed = options.seed;
    this.onSend = options.onSend;
    this.bucket = new TokenBucket(SEND_RATE, this.now());
    this.transport.onMessage((data, from) => this.onMessage(from, data as ToHost));
    this.transport.onPresence((e) => {
      if (e.type === "player") this.onPlayer(e.id, e.status);
      else if (e.type === "link") {
        this.link = e.state;
        if (e.state === "online") this.lastSent.clear();
        this.changed();
      } else if (e.type === "ended") {
        this.ended = e.why;
        if (e.why !== "replaced") this.forget();
        this.stop();
        this.notify();
      }
    });
  }

  // ---------- Opening and coming back ----------

  /** Connect. For a saved room, pass its snapshot and, if a game was running, that game. */
  async open(saved?: HostSnapshot, def?: AnyGame): Promise<void> {
    if (saved) this.restore(saved, def ?? null);
    await this.transport.connect();
    for (const [id, online] of this.transport.seats) {
      const p = this.players.get(id);
      if (p) p.online = online;
      else this.players.set(id, { id, name: null, online });
    }
    // Anyone who left while we were away, and anyone whose connection changed.
    for (const p of [...this.players.values()])
      if (!this.transport.seats.has(p.id)) this.onPlayer(p.id, "left");
      else if (saved) this.tellGame(p.id, p.online);
    if (this.stage === "play") this.run();
    this.changed();
  }

  private restore(s: HostSnapshot, def: AnyGame | null) {
    this.nameMode = s.nameMode;
    for (const [id, name] of s.players) this.players.set(id, { id, name, online: false });
    this.showLeaderboard = s.showLeaderboard;
    if (!s.game || !def) return;
    this.def = def;
    this.game = s.game;
    this.stage = s.stage;
    this.paused = s.paused;
    this.clockBase = s.clock;
    this.hireBots();
  }

  get code() {
    return this.transport.code;
  }

  get locked() {
    return this.transport.locked;
  }

  // ---------- For screens ----------

  /** For useSyncExternalStore. */
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  getVersion = () => this.version;

  /** Students who have a name, in the order they joined. */
  get named(): (RoomPlayer & { name: string })[] {
    return [...this.players.values()].filter((p): p is RoomPlayer & { name: string } => p.name !== null);
  }

  /** Students who arrived when every pod was full. */
  get waiting(): RoomPlayer[] {
    if (!this.game) return [];
    return this.named.filter((p) => !this.podOf(p.id));
  }

  podView(podId: number): { view: unknown; phase: PhaseInfo; finished: boolean; players: RoomPlayer[] } | null {
    const pod = this.game?.pods.find((p) => p.id === podId);
    if (!pod || !this.def) return null;
    return {
      view: this.def.viewForHost(pod.state),
      phase: this.def.phase(pod.state),
      finished: this.def.isFinished(pod.state),
      players: pod.players.flatMap((id) => this.players.get(id) ?? []),
    };
  }

  /** Everyone still in the room, best first, across all pods. */
  standings(podId?: number): Standing[] {
    if (!this.game || !this.def) return [];
    const rows: Standing[] = [];
    for (const pod of this.game.pods) {
      if (podId !== undefined && pod.id !== podId) continue;
      const scores = this.def.scores(pod.state);
      for (const id of pod.players) {
        const name = this.players.get(id)?.name;
        if (name) rows.push({ id, name, score: scores[id] ?? 0, pod: pod.id, place: 0 });
      }
    }
    rows.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    rows.forEach((r, i) => (r.place = i > 0 && rows[i - 1].score === r.score ? rows[i - 1].place : i + 1));
    return rows;
  }

  /** The top three places, for students who scored. With ties there can be more than three, but at most five. */
  podium(): Standing[] {
    return this.standings()
      .filter((s) => s.place <= 3 && s.score > 0)
      .slice(0, 5);
  }

  /** Milliseconds on the game clock. */
  clock(): number {
    return this.clockBase + (this.clockFrom === null ? 0 : this.now() - this.clockFrom);
  }

  // ---------- What the teacher can do ----------

  /** Bots count toward the fewest players, but somebody has to be here. */
  canStart(def: AnyGame, bots = 0): boolean {
    return this.named.length > 0 && this.named.length + bots >= def.meta.minPlayers;
  }

  get canPlayAgain(): boolean {
    return !!this.def && this.canStart(this.def, this.game?.bots?.count);
  }

  /**
   * `teams` is how many teams to make, for games that support them. Fewer than 2 means none. Bots take empty seats, so
   * they never add a board, and there may be fewer than were asked for.
   */
  start(def: AnyGame, config: Record<string, unknown>, teams = 0, bots: Bots = NO_BOTS) {
    if (!this.canStart(def, bots.count) || this.ended) return;
    const seed = this.fixedSeed ?? hashString(randomId(16));
    this.def = def;
    this.clockBase = 0;
    this.clockFrom = null;
    this.paused = false;
    this.debrief = null;
    this.held = [];
    this.heldActions.clear();
    const values = resolveParams(def.config as ParamSchema, config) as Record<string, unknown>;
    this.game = { id: def.meta.id, title: def.meta.title, config: values, seed, bots, pods: [] };
    this.hireBots();
    const order = shuffle(
      mulberry32(seed),
      this.named.map((p) => p.id),
    );
    if (def.meta.supportsTeams && teams >= 2) {
      this.game.teams = { names: TEAM_NAMES.slice(0, teams), of: {} };
      for (const id of order) this.joinTeam(id);
    }
    const max = maxPodSize(def, values);
    const pods = splitIntoPods(order, max);
    const shares = shareBots(
      pods.map((p) => p.length),
      bots.count,
      max,
    );
    const names = bringsBots(def) ? [] : botNames(streamFor("bots:names", seed), bots.count);
    let hired = 0;
    pods.forEach((ids, i) => {
      const own = names.slice(hired, hired + shares[i]).map((name, j) => ({ id: `bot${hired + j + 1}`, name }));
      hired += own.length;
      this.addPod(ids, shares[i], own);
    });
    this.stage = "play";
    this.run();
    this.changed();
  }

  /** Same room, same game, new pods and boards. */
  playAgain() {
    if (this.def && this.game) this.start(this.def, this.game.config, this.game.teams?.names.length, this.game.bots);
  }

  /** Back to the lobby to choose a different game. Everyone stays. */
  backToLobby() {
    this.stopClock();
    this.stage = "lobby";
    this.game = null;
    this.def = null;
    this.debrief = null;
    this.held = [];
    this.changed();
  }

  setPaused(on: boolean) {
    if (this.stage !== "play" || this.paused === on) return;
    // The game hears about it while its clock is stopped, either way round.
    if (on) {
      this.stopClock();
      this.paused = true;
      this.toAllPods({ type: "host", command: "pause" });
    } else {
      this.toAllPods({ type: "host", command: "resume" });
      this.paused = false;
      this.run();
    }
    this.changed();
  }

  /** Move on to the next phase, in one pod or all of them. */
  skipPhase(podId?: number) {
    if (this.stage !== "play") return;
    for (const pod of this.game!.pods)
      if (podId === undefined || pod.id === podId) this.apply(pod, { type: "host", command: "skip" });
    this.changed();
  }

  /** A choice made on the game's own screen, for every board. */
  choose(choice: unknown) {
    if (this.stage !== "play") return;
    this.toAllPods({ type: "host", command: "choose", choice });
    this.changed();
  }

  endGame() {
    if (this.stage !== "play") return;
    this.toAllPods({ type: "host", command: "end" });
    this.finish();
  }

  setShowLeaderboard(on: boolean) {
    this.showLeaderboard = on;
    this.changed();
  }

  /** Show a discussion question on the board and on every student's screen. Null hides it. */
  setDebrief(prompt: string | null) {
    this.debrief = prompt;
    this.changed();
  }

  setNameMode(mode: NameMode) {
    this.nameMode = mode;
    this.changed();
  }

  setLocked(on: boolean) {
    this.transport.setLocked(on);
    this.changed();
  }

  kick(id: string) {
    this.transport.kick(id);
    this.onPlayer(id, "left");
  }

  /** Give a student another name. Returns what's wrong with it, or null if it worked. */
  rename(id: string, raw: string): string | null {
    const p = this.players.get(id);
    if (!p) return "That student has left.";
    const result = checkName(raw, "custom", this.namesExcept(id));
    if (!result.ok) return result.why;
    p.name = result.name;
    const pod = this.podOf(id);
    if (pod) this.apply(pod, { type: "join", player: this.gamePlayer(id), back: true });
    this.changed();
    return null;
  }

  /** Let held text into the game, or turn it away. */
  moderate(heldId: string, approve: boolean) {
    const item = this.held.find((h) => h.id === heldId);
    if (!item) return;
    const action = this.heldActions.get(heldId);
    this.held = this.held.filter((h) => h !== item);
    this.heldActions.delete(heldId);
    const pod = this.podOf(item.playerId);
    if (approve && pod) this.apply(pod, { type: "action", playerId: item.playerId, action });
    else if (!approve) this.note(item.playerId, "Your teacher asked you to write something different.");
    this.changed();
  }

  /** Close the room for everyone. */
  closeRoom() {
    this.transport.endRoom();
    this.forget();
    this.dispose();
  }

  /** Stop without closing the room, e.g. when the page goes away. */
  dispose() {
    this.stop();
    this.transport.close();
  }

  // ---------- Players ----------

  private onPlayer(id: string, status: "joined" | "online" | "offline" | "left") {
    const known = this.players.get(id);
    if (status === "left") {
      if (!known) return;
      this.players.delete(id);
      if (this.game?.teams) delete this.game.teams.of[id];
      this.lastSent.delete(id);
      for (const h of this.held) if (h.playerId === id) this.heldActions.delete(h.id);
      this.held = this.held.filter((h) => h.playerId !== id);
      const pod = this.podOf(id);
      if (pod) {
        this.apply(pod, { type: "leave", playerId: id, gone: true });
        pod.players = pod.players.filter((p) => p !== id);
        this.seatWaiting();
      }
    } else {
      const online = status !== "offline";
      if (known) known.online = online;
      else this.players.set(id, { id, name: null, online });
      this.lastSent.delete(id); // a fresh page needs everything again
      this.tellGame(id, online);
    }
    this.changed();
  }

  private tellGame(id: string, online: boolean) {
    const pod = this.podOf(id);
    const name = this.players.get(id)?.name;
    if (!pod || !name) return;
    this.apply(
      pod,
      online ? { type: "join", player: this.gamePlayer(id), back: true } : { type: "leave", playerId: id, gone: false },
    );
  }

  private onMessage(from: string, m: ToHost) {
    const p = this.players.get(from);
    if (!p || !m || typeof m !== "object") return;
    if (m.k === "name") {
      if (p.name !== null) return;
      const result = this.nameFor(from, m.name, m.pass);
      p.name = result.ok ? result.name : null;
      p.nameProblem = result.ok ? undefined : result.why;
      // Send the answer even if it's the same as last time, so the student's button stops waiting.
      this.lastSent.delete(from);
      if (result.ok) this.seatWaiting();
      this.changed();
    } else if (m.k === "act") this.onAction(p, m.a);
    else if (m.k === "again") {
      this.lastSent.delete(from);
      this.changed();
    }
  }

  private onAction(p: RoomPlayer, raw: unknown) {
    const pod = this.podOf(p.id);
    if (!pod || !this.def || !p.name || this.stage !== "play" || this.paused) return;
    const action: unknown = this.def.parseAction(raw);
    if (action === null) return;
    const text = this.def.studentText?.(action) ?? null;
    if (text === null) {
      this.apply(pod, { type: "action", playerId: p.id, action });
    } else if (!isClean(text)) {
      this.note(p.id, "Please choose different words.");
    } else if (this.held.filter((h) => h.playerId === p.id).length < MAX_HELD_PER_PLAYER) {
      const id = randomId(8);
      this.heldActions.set(id, action);
      this.held = [...this.held, { id, playerId: p.id, name: p.name, text }];
    }
    this.changed();
  }

  /** Whether a student may have this name. An approved nickname needs its pass, however names are chosen. */
  private nameFor(id: string, name: unknown, pass: unknown): NameResult {
    if (typeof name === "string") {
      const owned = this.approved().filter((a) => sameName(a.name, name.trim()));
      if (typeof pass === "string" && owned.some((a) => a.pass === pass))
        return checkName(name, "custom", this.namesExcept(id));
      if (typeof pass === "string" && this.nameMode === "generated")
        return { ok: false, why: "Your teacher's screen doesn't have your nickname. Pick another name for now." };
      if (owned.length) return { ok: false, why: "That's someone's nickname. Pick another name." };
    }
    return checkName(name, this.nameMode, this.namesExcept(id));
  }

  private *namesExcept(id: string) {
    for (const p of this.players.values()) if (p.id !== id && p.name) yield p.name;
  }

  // ---------- Pods ----------

  private podOf = (id: string) => this.game?.pods.find((p) => p.players.includes(id));

  private hireBots() {
    this.crew?.stop();
    const { def, game } = this;
    if (!def || !game) return;
    const at = (id: string) =>
      this.game === game ? game.pods.find((p) => p.bots?.some((b) => b.id === id)) : undefined;
    this.crew = new BotCrew(
      def,
      game.bots?.skill ?? "easy",
      streamFor("bots", game.seed),
      (id) => {
        const pod = at(id);
        return pod ? def.viewForPlayer(pod.state, id) : null;
      },
      (id, raw) => {
        const pod = at(id);
        const action: unknown = def.parseAction(raw);
        if (pod && action !== null && this.apply(pod, { type: "action", playerId: id, action })) this.changed();
      },
    );
  }

  private wakeBots() {
    if (this.stage !== "play" || this.paused || this.closed) return;
    for (const pod of this.game!.pods)
      if (pod.bots?.length && !this.def!.isFinished(pod.state)) this.crew?.wake(pod.bots.map((b) => b.id));
  }

  /** Put someone on the smallest team. */
  private joinTeam(id: string) {
    const teams = this.game?.teams;
    if (!teams || teams.of[id]) return;
    const size = (t: string) => Object.values(teams.of).filter((o) => o === t).length;
    teams.of[id] = teams.names.reduce((a, b) => (size(b) < size(a) ? b : a));
  }

  /** What a game is told about a student who has a name. */
  private gamePlayer(id: string, name = this.players.get(id)!.name!): GamePlayer {
    this.joinTeam(id);
    const teamId = this.game?.teams?.of[id];
    return { id, name, ...(teamId && { teamId }) };
  }

  /** `count` is how many bots, for a game that brings its own. `bots` are the platform's. */
  private addPod(ids: string[], count = 0, bots: { id: string; name: string }[] = []) {
    const game = this.game!;
    const id = Math.max(0, ...game.pods.map((p) => p.id)) + 1;
    const players = [...ids.map((pid) => this.gamePlayer(pid)), ...bots.map((b) => this.gamePlayer(b.id, b.name))];
    const config = withBots(this.def!, game.config, { ...(game.bots ?? NO_BOTS), count });
    const rng = streamFor(`${game.id}:${id}:init`, game.seed);
    const state: unknown = this.def!.init({ config: config as never, players, now: this.clock(), rng });
    const pod: Pod = { id, players: ids, ...(bots.length > 0 && { bots }), state, step: 0 };
    game.pods.push(pod);
    for (const pid of ids)
      if (!this.players.get(pid)!.online) this.apply(pod, { type: "leave", playerId: pid, gone: false });
  }

  /**
   * Put late arrivals into the pod with the fewest people, or into a new pod once there are enough of them. If a bot
   * has the last seat, it gives it up.
   */
  private seatWaiting() {
    if (this.stage !== "play" || !this.def) return;
    const min = this.def.meta.minPlayers;
    const max = maxPodSize(this.def, this.game!.config);
    for (const p of this.waiting) {
      const open = this.game!.pods.filter((pod) => pod.players.length < max && !this.def!.isFinished(pod.state)).sort(
        (a, b) => a.players.length - b.players.length,
      )[0];
      if (!open) break;
      const bot = open.players.length + (open.bots?.length ?? 0) >= max ? open.bots?.at(-1) : undefined;
      if (bot) {
        open.bots = open.bots!.filter((b) => b !== bot);
        if (this.game!.teams) delete this.game!.teams.of[bot.id];
        this.apply(open, { type: "leave", playerId: bot.id, gone: true });
      }
      open.players = [...open.players, p.id];
      this.apply(open, { type: "join", player: this.gamePlayer(p.id), back: false });
      if (!p.online) this.apply(open, { type: "leave", playerId: p.id, gone: false });
    }
    const left = this.waiting.map((p) => p.id);
    if (left.length >= min) this.addPod(left.slice(0, max));
  }

  private toAllPods(e: GameEvent<unknown>) {
    for (const pod of this.game?.pods ?? []) this.apply(pod, e);
  }

  private apply(pod: Pod, event: GameEvent<unknown>): boolean {
    const game = this.game!;
    const rng = streamFor(`${game.id}:${pod.id}:${pod.step}`, game.seed);
    const step = this.def!.reduce(pod.state, event, { now: this.clock(), rng });
    for (const e of step.effects ?? []) this.effect(pod, e);
    if (step.state === pod.state) return false;
    pod.state = step.state;
    pod.step++;
    return true;
  }

  private effect(pod: Pod, e: GameEffect) {
    for (const id of e.to === "all" ? pod.players : [e.to]) if (pod.players.includes(id)) this.note(id, e.text);
  }

  private note(id: string, text: string) {
    this.sendNow(id, { k: "note", text });
  }

  private finish() {
    this.stopClock();
    this.stage = "end";
    this.paused = false;
    this.changed();
  }

  // ---------- Time ----------

  private run() {
    if (this.paused || this.closed) return;
    this.clockFrom ??= this.now();
    clearInterval(this.timers.tick);
    this.timers.tick = setInterval(() => this.tick(), TICK_MS);
    this.wakeBots();
  }

  private stopClock() {
    this.clockBase = this.clock();
    this.clockFrom = null;
    clearInterval(this.timers.tick);
    this.crew?.stop();
  }

  private tick() {
    let moved = false;
    for (const pod of this.game?.pods ?? []) moved = this.apply(pod, { type: "tick" }) || moved;
    if (moved) this.changed();
  }

  private stop() {
    this.closed = true;
    this.stopClock();
    clearTimeout(this.timers.flush);
    clearTimeout(this.timers.save);
  }

  // ---------- Sending ----------

  /** Something changed: redraw, save, and send every student whose view is different now. */
  private changed() {
    if (this.closed) return;
    const pods = this.game?.pods ?? [];
    if (this.stage === "play" && pods.length && pods.every((p) => this.def!.isFinished(p.state))) return this.finish();
    this.wakeBots();
    this.notify();
    this.timers.flush ??= setTimeout(() => this.flush(), FLUSH_MS);
    if (this.storage) this.timers.save ??= setTimeout(() => this.save(), SAVE_MS);
  }

  private notify() {
    this.version++;
    for (const fn of [...this.listeners]) fn();
  }

  private flush() {
    this.timers.flush = undefined;
    const podium = this.stage === "end" ? this.podium() : [];
    for (const p of this.players.values()) {
      if (!p.online) continue;
      const s = this.stateFor(p, podium);
      const text = JSON.stringify(s);
      if (this.lastSent.get(p.id) === text) continue;
      if (!this.bucket.take(this.now())) {
        // Too much at once. Whoever is left gets their newest view in a moment.
        this.timers.flush = setTimeout(() => this.flush(), 50);
        return;
      }
      const fresh = !this.lastSent.has(p.id);
      this.lastSent.set(p.id, text);
      this.sendNow(p.id, { k: "state", s: this.onlyChanges(p.id, s, fresh), clock: Math.round(this.clock()) });
    }
  }

  /** For a game with `sendsChanges`, swap the view for what's different in it. A fresh page always gets all of it. */
  private onlyChanges(id: string, s: PlayerState, fresh: boolean): PlayerState {
    const last = this.lastView.get(id);
    if (!this.def?.sendsChanges || s.view === undefined) {
      this.lastView.delete(id);
      return s;
    }
    const view = s.view as Record<string, unknown>;
    const n = (last?.n ?? 0) + 1;
    this.lastView.set(id, { n, view });
    if (fresh || !last) return { ...s, viewN: n };
    const { view: _, ...rest } = s;
    return { ...rest, viewN: n, changes: diffView(last.view, view) };
  }

  private stateFor(p: RoomPlayer, podium: Standing[]): PlayerState {
    const base: PlayerState = { stage: "lobby", nameMode: this.nameMode, name: p.name };
    if (!p.name) return { ...base, stage: "name", nameProblem: p.nameProblem };
    const { game, def } = this;
    if (!game || !def || this.stage === "lobby") return base;
    base.game = { id: game.id, title: game.title };
    base.debrief = this.debrief ?? undefined;
    const pod = this.podOf(p.id);
    if (this.stage === "end")
      return {
        ...base,
        stage: "end",
        result: {
          score: pod ? (def.scores(pod.state)[p.id] ?? 0) : 0,
          podium: podium.map(({ name, score }) => ({ name, score })),
        },
      };
    if (!pod) return { ...base, stage: "waiting" };
    return {
      ...base,
      stage: "play",
      pod: game.pods.length > 1 ? pod.id : undefined,
      paused: this.paused || undefined,
      phase: def.phase(pod.state, p.id),
      view: def.viewForPlayer(pod.state, p.id),
    };
  }

  private sendNow(id: string, m: ToPlayer) {
    if (isTooBig(JSON.stringify({ t: "to", to: id, d: m }))) {
      console.error(`[host] The view for ${this.game?.id} is over the size limit, so it wasn't sent.`);
      return;
    }
    this.onSend?.(id, m);
    this.transport.send(m, id);
  }

  // ---------- Surviving a refresh ----------

  snapshot(): HostSnapshot {
    return {
      v: 1,
      savedAt: Date.now(),
      code: this.code,
      key: this.transport.key,
      stage: this.stage,
      nameMode: this.nameMode,
      players: [...this.players.values()].map((p) => [p.id, p.name]),
      game: this.game,
      clock: this.clock(),
      paused: this.paused,
      showLeaderboard: this.showLeaderboard,
    };
  }

  /** Save now. Also call this when the page is about to go away. */
  save() {
    clearTimeout(this.timers.save);
    this.timers.save = undefined;
    if (this.closed) return;
    try {
      this.storage?.setItem(SNAPSHOT_KEY, JSON.stringify(this.snapshot()));
    } catch {
      // Storage blocked or full: the game goes on, but a refresh would lose it.
    }
  }

  private forget() {
    try {
      this.storage?.removeItem(SNAPSHOT_KEY);
    } catch {
      // nothing saved
    }
  }

  /** For the simulator: compare what was sent with what each player may know. */
  inspect(playerId: string): { def: AnyGame; state: unknown; podPlayers: string[]; podId: number } | null {
    const pod = this.podOf(playerId);
    return pod && this.def
      ? {
          def: this.def,
          state: pod.state,
          podPlayers: [...pod.players, ...(pod.bots ?? []).map((b) => b.id)],
          podId: pod.id,
        }
      : null;
  }
}

type Timer = ReturnType<typeof setTimeout>;

/** The room this browser was hosting, if it could still be open. */
export function readSnapshot(storage: KeyValue | null, now = Date.now()): HostSnapshot | null {
  try {
    const s = JSON.parse(storage?.getItem(SNAPSHOT_KEY) ?? "null") as HostSnapshot | null;
    return s?.v === 1 && typeof s.code === "string" && now - s.savedAt < 4 * 60 * 60_000 ? s : null;
  } catch {
    return null;
  }
}
