/**
 * `npm run sim -- <gameId> [--players 30] [--seed 1] [--teams 4] [--bots 3] [--<option> <value>]`, such as `--rounds 8`
 *
 * Any of the game's own options can be set by name. A game with a `ruleset` option plays each ruleset in
 * turn, unless you name one.
 *
 * A game with a `sim.ts` of its own also plays `--games N` (20) quick games with no network, checks its rules on each
 * and prints a balance report. `--skill` sets how good its bots are, where it has levels.
 *
 * Plays a whole game with bots through the real protocol: a relay server, a host session and one connection
 * per bot. Fails if anything crashes, a score is wrong, or a player is sent something they shouldn't know.
 */
import { mulberry32 } from "../src/core/math";
import { coerceParam } from "../src/core/params";
import type { ParamSchema } from "../src/core/types";
import type { AnyGame } from "../src/multiplayer/game";
import { HostSession } from "../src/multiplayer/hostSession";
import type { ToPlayer } from "../src/multiplayer/messages";
import { PlayerSession } from "../src/multiplayer/playerSession";
import { LIMITS } from "../src/multiplayer/protocol";
import { listGames, loadGame } from "../src/multiplayer/registry";
import { findLeak } from "../src/multiplayer/testing/leaks";
import { memoryStorage, until } from "../src/multiplayer/testing/memory";
import { createHostTransport, createPlayerTransport, webSocketWire } from "../src/multiplayer/transport";
import { startNodeRelay } from "../relay/node";

/** What a game's own sim.ts may export. */
interface GameSim {
  SKILL_NAMES: readonly string[];
  /** Shorter names for options, such as `{ pods: "podCount" }` for `--pods`. */
  FLAGS?: Record<string, string>;
  botFor(seat: number, seed: number, skill?: string): (view: unknown, rng: () => number) => unknown;
  runGames(
    options: { players: number; seed: number; skill?: string; config: Record<string, unknown>; teams: number },
    games: number,
  ): unknown;
  describe(report: unknown): string;
}
const sims = import.meta.glob<GameSim>("../src/games/*/sim.ts");

/** A bot thinks this long, so the message rate looks more like a class than a flood. */
const THINK_MS = [20, 200];
/** Well past the longest a bot thinks. */
const IDLE_MS = 600;
/** Long enough for a message to get around, when no bot is thinking. */
const QUIET_MS = 150;
/** A reveal that waits for the teacher at every beat takes a while, even at bot speed. */
const GIVE_UP_MS = 180_000;

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}

export async function main(_root: string, args: string[]) {
  const option = (name: string, fallback: number) => {
    const i = args.indexOf(`--${name}`);
    const n = i < 0 ? fallback : Number(args[i + 1]);
    check(Number.isInteger(n) && n > 0, `--${name} needs a whole number`);
    return n;
  };
  const id = args[0] ?? "";
  if (!listGames().some((g) => g.id === id)) {
    console.error(
      `Usage: npm run sim -- <gameId> [--players 30] [--seed 1] [--teams 4] [--bots 3] [--<option> <value>]\nGames: ${listGames()
        .map((g) => g.id)
        .join(", ")}`,
    );
    process.exitCode = 1;
    return;
  }
  const players = option("players", 30);
  const seed = option("seed", 1);
  check(players <= LIMITS.playersPerRoom, `A room holds at most ${LIMITS.playersPerRoom} players`);

  const teams = args.includes("--teams") ? option("teams", 0) : 0;

  // Bots that fill empty seats, besides the students, which are played by bots here too.
  const fillers = args.includes("--bots") ? option("bots", 0) : 0;

  const def: AnyGame = await loadGame(id);
  const own = await sims[`../src/games/${id}/sim.ts`]?.();
  const games = own ? option("games", 20) : 0;
  const skill = own && args.includes("--skill") ? args[args.indexOf("--skill") + 1] : undefined;
  check(!skill || own?.SKILL_NAMES.includes(skill), `--skill can be ${own?.SKILL_NAMES.join(", ")}`);
  const known = ["players", "seed", "teams", "bots", ...(own ? ["games", "skill"] : [])];
  check(!teams || def.meta.supportsTeams, `${def.meta.title} has no teams`);
  const schema = def.config as ParamSchema;
  const config: Record<string, unknown> = {};
  for (let i = 1; i < args.length; i += 2) {
    const name = args[i].replace(/^--/, "");
    const key = own?.FLAGS?.[name] ?? name;
    if (known.includes(key)) continue;
    check(args[i].startsWith("--") && key in schema, `${def.meta.title} has no option "${args[i]}"`);
    const raw = args[i + 1];
    config[key] = coerceParam(schema[key], schema[key].type === "boolean" ? raw === "true" : raw);
    check(config[key] !== undefined && raw !== undefined, `--${name} can't be ${raw}`);
  }
  const { ruleset } = schema;
  const rulesets = ruleset?.type === "select" && !config.ruleset ? ruleset.options : [null];
  const play = (seat: number) =>
    own ? own.botFor(seat, seed, skill) : (view: unknown, rng: () => number) => def.botAction(view, rng) as unknown;
  for (const r of rulesets)
    await simulate(def, players, seed, r === null ? config : { ...config, ruleset: r }, teams, fillers, play);
  if (own) console.log(`\n${own.describe(own.runGames({ players, seed, skill, config, teams }, games))}`);
}

async function simulate(
  def: AnyGame,
  players: number,
  seed: number,
  config: Record<string, unknown>,
  teams: number,
  fillers: number,
  play: (seat: number) => (view: unknown, rng: () => number) => unknown,
) {
  const relay = await startNodeRelay({ port: 0, host: "127.0.0.1" });
  const wire = webSocketWire(`ws://127.0.0.1:${relay.port}`);

  let checked = 0;
  let biggest = 0;
  const problems: string[] = [];
  const host: HostSession = new HostSession({
    transport: createHostTransport(wire),
    nameMode: "custom",
    seed,
    onSend(playerId, message: ToPlayer) {
      const text = JSON.stringify(message);
      biggest = Math.max(biggest, text.length);
      const now = host.inspect(playerId);
      if (!now) return;
      checked++;
      const leak = findLeak(now.def, now.state, now.podPlayers, playerId, text);
      if (leak) problems.push(`${playerId} was sent ${leak}'s secret`);
      const projector = JSON.stringify(host.podView(now.podId)?.view);
      const shown = findLeak(now.def, now.state, now.podPlayers, null, projector);
      if (shown) problems.push(`The projector shows ${shown}'s secret`);
    },
  });
  const bots: PlayerSession[] = [];

  try {
    await host.open();
    for (let i = 0; i < players; i++) {
      const bot = new PlayerSession(createPlayerTransport(wire, host.code, memoryStorage()));
      bots.push(bot);
      await bot.connect();
      bot.submitName(`Bot ${i + 1}`);
    }
    await until(() => host.named.length === players, "every bot to join", 10_000);

    const lobby = { ...relay.stats };
    const startedAt = Date.now();
    const timers = new Set<ReturnType<typeof setTimeout>>();
    bots.forEach((bot, i) => {
      const rng = mulberry32(seed * 1000 + i);
      const move = play(i);
      let thinking = false;
      bot.subscribe(() => {
        if (thinking || bot.state?.stage !== "play") return;
        thinking = true;
        const timer = setTimeout(
          () => {
            timers.delete(timer);
            thinking = false;
            if (bot.state?.stage !== "play") return;
            const action: unknown = move(bot.state.view, rng);
            if (action !== null) bot.act(action);
          },
          THINK_MS[0] + rng() * (THINK_MS[1] - THINK_MS[0]),
        );
        timers.add(timer);
      });
    });

    host.start(def, config, teams, { count: fillers, skill: "mixed" });
    const pods = host.game!.pods.map((p) => p.players.length + (p.bots?.length ?? 0));
    let lastStep = -1;
    let lastMove = Date.now();
    while (host.stage !== "end") {
      check(problems.length === 0, problems[0]);
      check(Date.now() - startedAt < GIVE_UP_MS, "The game didn't finish in three minutes");
      const step = host.game!.pods.reduce((sum, p) => sum + p.step, 0);
      if (step !== lastStep) [lastStep, lastMove] = [step, Date.now()];
      else if (Date.now() - lastMove > (timers.size ? IDLE_MS : QUIET_MS)) {
        host.skipPhase(); // a game whose reveal waits for the teacher
        lastMove = Date.now();
      }
      await new Promise((r) => setTimeout(r, 10));
    }
    const seconds = (Date.now() - startedAt) / 1000;
    for (const t of timers) clearTimeout(t);
    await until(() => bots.every((b) => b.state?.stage === "end"), "every bot to see the result");
    check(problems.length === 0, problems[0]);

    // What each player was told must match the game's own scores.
    for (const pod of host.game!.pods) {
      const scores = def.scores(pod.state);
      for (const playerId of pod.players) {
        const told = bots.find((b) => b.transport.playerId === playerId)?.state?.result?.score;
        check(told === scores[playerId], `${playerId} was told ${told} points, not ${scores[playerId]}`);
      }
    }
    const total = host.standings().reduce((sum, s) => sum + s.score, 0);

    const s = relay.stats;
    const count = s.messagesIn + s.messagesOut - lobby.messagesIn - lobby.messagesOut;
    const bytes = s.bytesIn + s.bytesOut - lobby.bytesIn - lobby.bytesOut;
    console.log(`
✓ ${def.meta.title}${typeof config.ruleset === "string" ? ` (${config.ruleset})` : ""}: ${players} players in pods of ${pods.join(", ")}, finished in ${seconds.toFixed(1)} s (bots play fast)
  Scores       match what every player was told; ${total} points in all
  Secrets      ${checked} messages checked, no leaks
  Traffic      ${count} messages through the relay (in and out), ${(count / seconds).toFixed(0)} per second
  Size         ${(bytes / count).toFixed(0)} bytes on average, biggest ${biggest} (limit ${LIMITS.messageBytes})
  Per student  ${(((s.bytesOut - lobby.bytesOut) / players / 1024) * (players / (players + 1))).toFixed(0)} KB received, about, for the whole game`);
  } finally {
    for (const b of bots) b.dispose();
    host.dispose();
    await relay.close();
  }
}
