/** How the game moves. Pure: time and chance come in from outside, and nothing here waits for an animation. */
import { shuffle, streamFor } from "../../core/math";
import { agreementPoints, equivalent, mustParse, parseExpr, render } from "../../core/math/expr";
import type { GameContext, GameEvent, GamePlayer, GameStep } from "../../multiplayer/game";
import { BANK, type Category } from "./bank";
import { botAction } from "./bots";
import { dealPod } from "./cards";
import { votingPods } from "./pods";
import { beatMs, lastBeat } from "./reveal";
import {
  doneVoting,
  doneWriting,
  flagFor,
  inRound,
  isDouble,
  playerOf,
  podOf,
  present,
  promptOf,
  RANGE,
  roundGains,
  TRIES,
  votersOf,
  type FakeRecord,
  type Phase,
  type Player,
  type RoundPrompt,
  type State,
} from "./state";
import { viewForPlayer } from "./views";

export type Action =
  | { type: "submit"; round: number; text: string }
  | { type: "lock"; round: number }
  | { type: "vote"; round: number; card: number }
  | { type: "lockVote"; round: number }
  | { type: "test"; round: number; x: number };

/** What the teacher can press on the projector. */
export type Choice = { type: "next" } | { type: "calm"; on: boolean };

const SHOW_MS = 4500;
const BUILD_MS = 3500;
const PROOF_MS = 20_000;
const SCORES_MS = 10_000;
/** How likely a practice bot is to do something on each tick (four a second). */
const BOT_PACE = 0.12;

// ---------- Setting up ----------

/** Easier prompts first. If the filters leave too few, it adds others, the closest matches first. */
export function choosePrompts(
  rounds: number,
  tiers: readonly number[],
  categories: readonly Category[],
  own: RoundPrompt[],
  rng: () => number,
): RoundPrompt[] {
  const misses = (p: (typeof BANK)[number]) =>
    (categories.includes(p.category) ? 0 : 2) + (tiers.includes(p.tier) ? 0 : 1);
  const chosen = shuffle(rng, BANK)
    .sort((a, b) => misses(a) - misses(b))
    .slice(0, Math.max(0, rounds - own.length))
    .sort((a, b) => a.tier - b.tier)
    .map((p): RoundPrompt => {
      const { variable = "x" } = p;
      const tidy = (src: string) => render(mustParse(src, variable)).text;
      return {
        id: p.id,
        variable,
        expression: tidy(p.expression),
        answer: tidy(p.answer),
        category: p.category,
        mistakes: p.mistakes.map((m) => ({ ...m, expr: tidy(m.expr) })),
      };
    });
  return [...own.slice(0, rounds), ...chosen];
}

export const newPlayer = ({ id, name, teamId }: GamePlayer, seat: number, since: number): Player => ({
  id,
  name,
  ...(teamId !== undefined && { teamId }),
  seat,
  here: true,
  since,
  score: 0,
  fooled: 0,
  wasFooled: 0,
  found: 0,
  streak: 0,
  best: null,
});

const BOT_NAMES = "Ada Blaise Carl Dot Emmy Fibo Gauss Hypatia Isaac Jade Kepler Lovelace".split(" ");

export function withBots(players: Player[], count: number): Player[] {
  const out = [...players];
  const teams = [...new Set(players.flatMap((p) => p.teamId ?? []))];
  for (let i = 0; i < count; i++) {
    const size = (t: string) => out.filter((p) => p.teamId === t).length;
    const teamId = teams.length ? teams.reduce((a, b) => (size(b) < size(a) ? b : a)) : undefined;
    out.push({ ...newPlayer({ id: `bot-${i + 1}`, name: `Bot ${BOT_NAMES[i]}`, teamId }, out.length, 1), bot: true });
  }
  return out;
}

export function startRound(s: State, round: number, now: number): State {
  const players = s.players.map((p) => (p.since > round ? { ...p, since: round } : p));
  return {
    ...s,
    phase: "show",
    endsAt: now + SHOW_MS,
    round,
    players,
    entries: Object.fromEntries(
      players
        .filter((p) => !p.gone)
        .map((p) => [p.id, { triesLeft: TRIES, rejected: null, fake: null, agree: [], locked: false }]),
    ),
    pods: [],
    ballots: {},
    beat: 0,
    gains: {},
  };
}

// ---------- Moving on ----------

/** Nobody waits for a timer once everyone who is connected has finished. */
function settle(s: State, ctx: GameContext): State {
  const done = s.phase === "write" ? doneWriting : s.phase === "vote" ? doneVoting : null;
  const active = inRound(s).filter((p) => p.here);
  // Bots alone don't move the game on while every student is offline.
  if (!done || !active.some((p) => !p.bot) || !active.every((p) => done(s, p.id))) return s;
  return next(s, ctx);
}

function build(s: State, { now, rng }: GameContext): State {
  const pods = votingPods(inRound(s), s.settings.podSize, rng).map((ids) => dealPod(s, ids, rng));
  return {
    ...s,
    phase: "build",
    endsAt: now + BUILD_MS,
    pods,
    ballots: Object.fromEntries(inRound(s).map((p) => [p.id, { card: null, locked: false, tests: [] }])),
  };
}

/** The reveal is over: hand out the points and remember the round. */
function score(s: State): State {
  const gains = roundGains(s);
  const prompt = promptOf(s);
  const cards = s.pods.flatMap((pod) =>
    pod.cards.map((card, i) => ({ card, votes: votersOf(s, pod, i).length, voters: votersOf(s, pod, i) })),
  );
  const fakes = cards.filter(({ card }) => card.kind === "fake");
  const reals = cards.filter(({ card }) => card.kind === "real");
  const isIn = (list: typeof cards, id: string) => list.some(({ voters }) => voters.some((v) => v.id === id));
  return {
    ...s,
    gains,
    players: s.players.map((p) => {
      if (!s.entries[p.id]) return p;
      const mine = fakes.find(({ card }) => card.authors.includes(p.id));
      const fooled = mine?.votes ?? 0;
      return {
        ...p,
        score: p.score + (gains[p.id] ?? 0),
        fooled: p.fooled + fooled,
        wasFooled: p.wasFooled + (s.ballots[p.id]?.card != null && !isIn(reals, p.id) ? 1 : 0),
        found: p.found + (isIn(reals, p.id) ? 1 : 0),
        streak: fooled ? p.streak + 1 : 0,
        best: mine && fooled > (p.best?.votes ?? 0) ? { text: mine.card.text, votes: fooled } : p.best,
      };
    }),
    history: [
      ...s.history,
      {
        round: s.round,
        expression: prompt.expression,
        answer: prompt.answer,
        category: prompt.category,
        double: isDouble(s),
        votes: cards.reduce((sum, c) => sum + c.votes, 0),
        found: reals.reduce((sum, c) => sum + c.votes, 0),
        fakes: fakes.map(({ card, votes }): FakeRecord => ({
          text: card.text,
          names: card.authors.flatMap((id) => playerOf(s, id)?.name ?? []),
          votes,
          mistake: prompt.mistakes[card.mistake] ?? null,
          agree: card.agree,
        })),
        house: cards
          .filter((c) => c.card.kind === "house" && c.votes)
          .map((c) => ({ text: c.card.text, votes: c.votes })),
      },
    ],
  };
}

/** The next step: another beat, or another phase. Timers, "everyone's done" and the teacher all come here. */
export function next(s: State, ctx: GameContext): State {
  const { now } = ctx;
  const auto = (ms: number) => (s.settings.autoAdvance ? now + ms : null);
  const go = (phase: Phase, endsAt: number | null, from = s): State => ({ ...from, phase, endsAt });
  switch (s.phase) {
    case "show":
      return go("write", now + s.settings.writeMs);
    case "write":
      return build(s, ctx);
    case "build":
      return go("vote", now + s.settings.voteMs);
    case "vote": {
      const r = { ...s, phase: "reveal" as const, beat: 0 };
      return { ...r, endsAt: auto(beatMs(r)) };
    }
    case "reveal": {
      if (s.beat >= lastBeat(s)) return go("proof", auto(PROOF_MS), score(s));
      const r = { ...s, beat: s.beat + 1 };
      return { ...r, endsAt: auto(beatMs(r)) };
    }
    case "proof":
      return go("scores", auto(SCORES_MS));
    case "scores":
      return s.round < s.settings.rounds ? startRound(s, s.round + 1, now) : go("debrief", null);
    case "debrief":
    case "over":
      return go("over", null);
  }
}

// ---------- What players do ----------

function act(s: State, id: string, a: Action, ctx: GameContext): GameStep<State> {
  const same = { state: s };
  if (a.round !== s.round) return same;
  const entry = s.entries[id];
  const ballot = s.ballots[id];
  const player = playerOf(s, id);
  if (!entry || !player || player.gone) return same;

  if (s.phase === "write" && !doneWriting(s, id)) {
    const save = (changes: Partial<typeof entry>): GameStep<State> => ({
      state: settle({ ...s, entries: { ...s.entries, [id]: { ...entry, ...changes } } }, ctx),
    });
    if (a.type === "lock") return entry.fake ? save({ locked: true }) : same;
    if (a.type !== "submit") return same;
    const prompt = promptOf(s);
    const parsed = parseExpr(a.text, { variable: prompt.variable });
    // The student's screen catches this first. Either way it costs nothing.
    if (!parsed.ok) return { state: s, effects: [{ type: "note", to: id, text: parsed.error }] };
    const truth = mustParse(prompt.expression, prompt.variable);
    const { text } = render(parsed.expr);
    if (equivalent(parsed.expr, truth))
      return save({ triesLeft: entry.triesLeft - 1, rejected: { n: (entry.rejected?.n ?? 0) + 1, text } });
    return text === entry.fake ? same : save({ fake: text, agree: agreementPoints(truth, parsed.expr, RANGE) });
  }

  if (s.phase === "vote" && ballot && !ballot.locked) {
    const save = (changes: Partial<typeof ballot>): GameStep<State> => ({
      state: settle({ ...s, ballots: { ...s.ballots, [id]: { ...ballot, ...changes } } }, ctx),
    });
    if (a.type === "lockVote") return ballot.card === null ? same : save({ locked: true });
    if (a.type === "vote") {
      const card = podOf(s, id)?.cards[a.card];
      return !card || flagFor(s, id, card) || ballot.card === a.card ? same : save({ card: a.card });
    }
    if (a.type === "test")
      return ballot.tests.length >= s.settings.tests || ballot.tests.includes(a.x)
        ? same
        : save({ tests: [...ballot.tests, a.x] });
  }
  return same;
}

/** Practice bots play through the same views and moves as everyone else. */
function runBots(s: State, ctx: GameContext): State {
  if (s.phase !== "write" && s.phase !== "vote") return s;
  if (!s.players.some((p) => p.bot)) return s;
  // The platform's random numbers repeat until something changes, so the time goes in too. Otherwise a tick
  // on which every bot decides to wait would be followed by the same tick forever.
  const rng = streamFor(`bots:${ctx.now}`, Math.floor(ctx.rng() * 2 ** 32));
  // They hurry up as the step goes on, so nobody waits long for the last one.
  const full = s.phase === "write" ? s.settings.writeMs : s.settings.voteMs;
  const spent = s.endsAt === null ? 0 : Math.max(0, full - (s.endsAt - ctx.now));
  const pace = BOT_PACE * (1 + spent / 4000);
  let out = s;
  for (const bot of s.players) {
    if (!bot.bot || rng() > pace) continue;
    const action = botAction(viewForPlayer(out, bot.id), rng);
    if (action) out = act(out, bot.id, action, ctx).state;
  }
  return out;
}

export function reduce(s: State, e: GameEvent<Action>, ctx: GameContext): GameStep<State> {
  if (s.phase === "over") return { state: s };
  switch (e.type) {
    case "action":
      return act(s, e.playerId, e.action, ctx);
    case "tick":
      return { state: s.endsAt !== null && ctx.now >= s.endsAt ? next(s, ctx) : runBots(s, ctx) };
    case "host": {
      if (e.command === "skip") return { state: next(s, ctx) };
      if (e.command === "end")
        return { state: { ...(s.phase === "reveal" ? score(s) : s), phase: "over", endsAt: null } };
      if (e.command !== "choose") return { state: s };
      const c = e.choice as Partial<Extract<Choice, { type: "calm" }>> | { type: "next" } | null;
      if (c?.type === "next") return { state: next(s, ctx) };
      if (c?.type === "calm" && typeof c.on === "boolean" && c.on !== s.calm) return { state: { ...s, calm: c.on } };
      return { state: s };
    }
    case "join": {
      const { id, name, teamId } = e.player;
      const known = playerOf(s, id);

      if (known && !known.gone) {
        const p = { ...known, name, ...(teamId !== undefined && { teamId }), here: true };
        return { state: { ...s, players: s.players.map((o) => (o.id === id ? p : o)) } };
      }
      const seat = Math.max(-1, ...s.players.map((p) => p.seat)) + 1;
      const joined = newPlayer(e.player, seat, s.round + 1);
      return { state: { ...s, players: [...s.players.filter((p) => p.id !== id), joined] } };
    }
    case "leave": {
      const players = s.players.map((p) =>
        p.id !== e.playerId ? p : { ...p, here: false, ...(e.gone && { gone: true as const }) },
      );
      return { state: settle({ ...s, players }, ctx) };
    }
  }
}

export const scores = (s: State) =>
  Object.fromEntries(present(s).flatMap((p) => (p.bot ? [] : [[p.id, p.score] as const])));

/** Kept next to the action type: anything a browser sends goes through here first. */
export function parseAction(raw: unknown): Action | null {
  const a = raw as Record<string, unknown> | null;
  if (!a || typeof a !== "object" || !Number.isInteger(a.round)) return null;
  const round = a.round as number;
  const whole = (n: unknown, from: number, to: number): n is number =>
    Number.isInteger(n) && (n as number) >= from && (n as number) <= to;
  switch (a.type) {
    case "submit":
      return typeof a.text === "string" && a.text.length <= 100 ? { type: "submit", round, text: a.text } : null;
    case "lock":
    case "lockVote":
      return { type: a.type, round };
    case "vote":
      return whole(a.card, 0, 20) ? { type: "vote", round, card: a.card } : null;
    case "test":
      return whole(a.x, RANGE[0], RANGE[1]) ? { type: "test", round, x: a.x + 0 } : null;
    default:
      return null;
  }
}
