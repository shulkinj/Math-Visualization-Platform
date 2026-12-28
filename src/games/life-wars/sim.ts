/**
 * `npm run sim -- life-wars`: whole games between bots of known skill, with no network, checked against the rules as
 * they go, and a report for tuning. Only the simulator and the tests load this file.
 */
import { countAlone, packZone, unpackZone, ZONE, ZONE_CELLS } from "../../core/life";
import { pick, shuffle, streamFor } from "../../core/math";
import { defaultsOf } from "../../core/params";
import type { GameEvent } from "../../multiplayer/game";
import { findLeak } from "../../multiplayer/testing/leaks";
import { playWith, search, TRIES } from "./bots";
import game from "./index";
import { boardSize, cornerOf, EMPTY } from "./layout";
import type { Action } from "./rules";
import { groupScores, type State } from "./state";
import type { PlayerView } from "./views";

/** The bots' levels, and two ways to play badly that a good game should beat. */
export const SKILL_NAMES = ["random", "memorized", "easy", "medium", "hard"] as const;
type Skill = (typeof SKILL_NAMES)[number];

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}

/** Openings found with no wild cells about, as if looked up beforehand. */
const MEMORIZED = 12;
const PRACTICE = 250;
const openings = new Map<string, number[][]>();
function memorized(cells: number, generations: number): number[][] {
  const key = `${cells}:${generations}`;
  if (!openings.has(key))
    openings.set(
      key,
      Array.from({ length: MEMORIZED }, (_, i) =>
        search({ cells, generations, wild: [] }, PRACTICE, streamFor(`opening:${i}`, 1)),
      ),
    );
  return openings.get(key)!;
}

/** Fill up with cells anywhere they fit. */
function fill(cells: readonly number[], count: number, wild: readonly number[], rng: () => number): number[] {
  const kept = cells.filter((i) => !wild.includes(i));
  const free = Array.from({ length: ZONE_CELLS }, (_, i) => i).filter((i) => !wild.includes(i) && !kept.includes(i));
  return [...kept, ...shuffle(rng, free)].slice(0, count);
}

const chooser = (skill: Skill, v: PlayerView, rng: () => number) => (wild: number[]) =>
  skill === "random" ? fill([], v.cells, wild, rng)
  : skill === "memorized" ? fill(pick(rng, memorized(v.cells, v.generations)), v.cells, wild, rng)
  : search({ ...v, wild }, TRIES[skill], rng); // prettier-ignore

const skillOf = (seat: number, skill?: Skill): Skill => skill ?? SKILL_NAMES[seat % SKILL_NAMES.length];

/** For the networked simulator: how the bot in this seat plays. */
export const botFor =
  (seat: number, _seed: number, skill?: Skill) =>
  (view: PlayerView, rng: () => number): Action | null =>
    playWith(view, chooser(skillOf(seat, skill), view, rng));

export interface Tally {
  rounds: number;
  held: number;
  /** Rounds that ended with nothing. */
  none: number;
  games: number;
  /** Finished in the top fifth of their game. */
  top: number;
}

export interface Report {
  games: number;
  skills: Record<Skill, Tally>;
  /** Placements that ended differently from the same zone run alone. */
  touched: { yes: number; of: number };
  wild: number;
  alive: number;
  area: number;
  biggest: number;
}

export const emptyReport = (): Report => ({
  games: 0,
  skills: Object.fromEntries(
    SKILL_NAMES.map((k) => [k, { rounds: 0, held: 0, none: 0, games: 0, top: 0 }]),
  ) as Report["skills"],
  touched: { yes: 0, of: 0 },
  wild: 0,
  alive: 0,
  area: 0,
  biggest: 0,
});

export interface GameOptions {
  players: number;
  seed: number;
  skill?: Skill;
  config?: Record<string, unknown>;
  teams?: number;
  /** Search every message for other players' secrets, and measure it. Slower. */
  leaks?: boolean;
}

/** Plays one game, throws if any rule is broken, and adds what happened to the report. */
export function playGame(
  { players, seed, skill, config = {}, teams = 0, leaks = true }: GameOptions,
  report: Report,
): State {
  const ids = Array.from({ length: players }, (_, i) => `p${i + 1}`);
  // So that no way of playing always sits in the same seats.
  const seats = shuffle(streamFor("sim:seats", seed), ids.map((_, i) => i)); // prettier-ignore
  const skills = seats.map((i) => skillOf(i, skill));
  const rngs = ids.map((_, i) => streamFor(`sim:${i}`, seed));
  let step = 0;
  let now = 0;
  let state: State = game.init({
    config: { ...defaultsOf(game.config), ...config } as never,
    players: ids.map((id, i) => ({ id, name: `Bot ${i + 1}`, ...(teams && { teamId: `team${i % teams}` }) })),
    now,
    rng: streamFor("sim:init", seed),
  });
  const send = (e: GameEvent<Action>) => {
    const next = game.reduce(state, e, { now, rng: streamFor(`sim:step:${step}`, seed) }).state;
    if (next !== state) step++;
    state = next;
  };
  const look = () => {
    if (!leaks) return;
    for (const viewer of [null, ...ids]) {
      const text = JSON.stringify(viewer === null ? game.viewForHost(state) : game.viewForPlayer(state, viewer));
      const leak = findLeak(game, state, ids, viewer, text);
      check(!leak, `${viewer ?? "The projector"} can see ${leak}'s secret in round ${state.round}`);
      if (viewer !== null) report.biggest = Math.max(report.biggest, text.length);
    }
  };

  look();
  while (!game.isFinished(state)) {
    const { phase, round } = state;
    if (phase === "intro" || phase === "place") {
      ids.forEach((id, i) => {
        if (state.phase !== phase) return;
        const v = game.viewForPlayer(state, id);
        const move = playWith(v, chooser(skills[i], v, rngs[i]));
        if (!move) return;
        const action = game.parseAction(JSON.parse(JSON.stringify(move)));
        check(action, `Not a move: ${JSON.stringify(move)}`);
        send({ type: "action", playerId: id, action });
        if (i === ids.length >> 1) look();
      });
      check(state.phase !== phase, "Everyone moved, but somebody's placement was refused");
      if (phase === "place") checkRun(state, skills, report, leaks);
    }
    if (state.phase === phase && state.round === round) {
      now += 1000;
      send({ type: "host", command: "skip" });
    }
    look();
  }

  report.games++;
  const line = state.players.map((p) => p.score).sort((a, b) => b - a)[Math.max(0, Math.round(players / 5) - 1)];
  state.players.forEach((p, i) => {
    const t = report.skills[skills[i]];
    t.games++;
    if (p.score >= line) t.top++;
  });
  const total = state.players.reduce((sum, p) => sum + p.score, 0);
  check(groupScores(state).reduce((a, b) => a + b, 0) === total, "Players' points don't add up to their group's");
  return state;
}

/** Works out who holds what again, the slow and obvious way, and compares. */
function checkRun(s: State, skills: readonly Skill[], report: Report, slowly: boolean) {
  const { last } = s;
  check(s.phase === "run" && last, "The run didn't start");
  const wild = unpackZone(last.wild)!;
  const { w, h } = boardSize(last);
  const groupAt = (place: number) => s.players[last.places[place]].group;

  if (slowly) {
    // Colors only: "wild", or a group.
    let board = new Map<string, string>();
    last.places.forEach((seat, place) => {
      if (seat === EMPTY) return;
      const { x, y } = cornerOf(last, place);
      const put = (i: number, c: string) => board.set(`${x + (i % ZONE)},${y + Math.floor(i / ZONE)}`, c);
      wild.forEach((i) => put(i, "wild"));
      unpackZone(last.planted[place])!.forEach((i) => put(i, `${groupAt(place)}`));
    });
    for (let g = 0; g < s.settings.generations; g++) {
      const next = new Map<string, string>();
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const near: string[] = [];
          for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++) {
              const c = dx || dy ? board.get(`${(x + dx + w) % w},${(y + dy + h) % h}`) : undefined;
              if (c !== undefined) near.push(c);
            }
          const now = board.get(`${x},${y}`);
          if (now !== undefined && (near.length === 2 || near.length === 3)) next.set(`${x},${y}`, now);
          else if (now === undefined && near.length === 3)
            next.set(`${x},${y}`, near.find((c, i) => near.indexOf(c) !== i) ?? "wild");
        }
      board = next;
    }
    const want = new Map<string, number>();
    for (const c of board.values()) want.set(c, (want.get(c) ?? 0) + 1);
    check((want.get("wild") ?? 0) === last.wildHeld, "The wild cells don't add up");
    s.groups.forEach((_, g) => {
      const got = last.held.reduce((sum, n, place) => sum + (last.places[place] !== EMPTY && groupAt(place) === g ? n : 0), 0); // prettier-ignore
      check(got === (want.get(`${g}`) ?? 0), `Group ${g} should hold ${want.get(`${g}`) ?? 0}, not ${got}`);
    });
  }

  last.places.forEach((seat, place) => {
    if (seat === EMPTY) return check(last.held[place] === 0, "An empty place holds cells");
    const cells = unpackZone(last.planted[place])!;
    check(cells.length <= s.settings.cells && !cells.some((i) => wild.includes(i)), "A placement breaks the rules");
    check(packZone(cells) === last.planted[place], "A placement isn't packed the usual way");
    const t = report.skills[skills[seat]];
    t.rounds++;
    t.held += last.held[place];
    if (!last.held[place]) t.none++;
    report.touched.of++;
    if (countAlone(cells, wild, s.settings.generations) !== last.held[place]) report.touched.yes++;
  });
  report.wild += last.wildHeld;
  report.alive += last.wildHeld + last.held.reduce((a, b) => a + b, 0);
  report.area += w * h;
}

export function runGames(options: GameOptions, games: number): Report {
  const report = emptyReport();
  for (let i = 0; i < games; i++) {
    // Reading every message and running the board the slow way takes a while, so do it for the first few.
    const one = { ...options, seed: options.seed + i, leaks: options.leaks ?? i < 2 };
    const end = playGame(one, report);
    // The first game again, to be sure the seed decides everything.
    if (i === 0) check(JSON.stringify(playGame({ ...one, leaks: false }, emptyReport())) === JSON.stringify(end), "The same seed played out differently"); // prettier-ignore
  }
  return report;
}

export function describe(r: Report): string {
  const percent = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : "–");
  const line = (cells: string[]) => `  ${cells.map((c, i) => (i ? c.padStart(16) : c.padEnd(11))).join("")}`;
  return [
    `Balance over ${r.games} ${r.games === 1 ? "game" : "games"}`,
    line(["", "cells a round", "nothing left", "top fifth"]),
    ...SKILL_NAMES.filter((k) => r.skills[k].rounds).map((k) => {
      const t = r.skills[k];
      return line([k, (t.held / t.rounds).toFixed(1), percent(t.none, t.rounds), percent(t.top, t.games)]);
    }),
    `  Touched    ${percent(r.touched.yes, r.touched.of)} of placements ended differently from their zone run alone`,
    `  Board      ${percent(r.alive, r.area)} alive at the end, ${percent(r.wild, r.alive)} of that wild`,
    `  Messages   biggest whole view ${r.biggest} bytes`,
  ].join("\n");
}
