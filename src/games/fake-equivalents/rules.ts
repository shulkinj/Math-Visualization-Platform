/** How the game moves. Pure: time and chance come in from outside, and nothing here waits for an animation. */
import { pick, shuffle, streamFor } from "../../core/math";
import { agreementPoints, equivalent, mustParse, parseExpr, render } from "../../core/math/expr";
import type { GameContext, GameEvent, GamePlayer, GameStep } from "../../multiplayer/game";
import { BANK, type Category } from "./bank";
import { botOf, playBot, thinkMs, type Skill } from "./bots";
import { dealPod, dealTruths } from "./cards";
import { CARDS, dealChallenges, eligibleCards, sameValueAt, satisfies } from "./challenges";
import { tooClose } from "./disguise";
import { votingPods } from "./pods";
import { beatMs, lastBeat } from "./reveal";
import { settleRound } from "./settle";
import {
  doneVoting,
  doneWriting,
  flagFor,
  inRound,
  isDouble,
  isTarget,
  isTruths,
  planOf,
  playerOf,
  podOf,
  present,
  promptOf,
  RANGE,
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
  | { type: "test"; round: number; x: number }
  /** Trade a constraint card for another, once a game. */
  | { type: "swap"; round: number }
  | { type: "wager"; round: number; chips: number };

/** What the teacher can press on the projector. */
export type Choice = { type: "next" } | { type: "calm"; on: boolean };

const SHOW_MS = 4500;
const BUILD_MS = 3500;
const PROOF_MS = 20_000;
const SCORES_MS = 10_000;
/** Caps. The teacher can move on from either at any time. */
const INTRO_MS = 20_000;
const STAKES_MS = 15_000;
export const MAX_WAGER = 5;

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

export function withBots(players: Player[], count: number, seed: number, skill?: Skill): Player[] {
  const out = [...players];
  const teams = [...new Set(players.flatMap((p) => p.teamId ?? []))];
  for (let i = 0; i < count; i++) {
    const size = (t: string) => out.filter((p) => p.teamId === t).length;
    const teamId = teams.length ? teams.reduce((a, b) => (size(b) < size(a) ? b : a)) : undefined;
    out.push({
      ...newPlayer({ id: `bot-${i + 1}`, name: `Bot ${BOT_NAMES[i]}`, teamId }, out.length, 1),
      bot: true,
      skill: skill ?? botOf(i, seed).skill,
    });
  }
  return out;
}

export function startRound(s: State, round: number, now: number): State {
  const plan = s.plan[round - 1];
  const intro = plan.intros.length > 0;
  const dealt = dealChallenges(
    s.players.filter((p) => !p.gone),
    plan,
    s.prompts[round - 1],
    streamFor(`challenges:${round}`, s.seed),
  );
  const players = s.players.map((p) => ({
    ...p,
    since: Math.min(p.since, round),
    ...(dealt[p.id] && { lead: dealt[p.id].lead }),
  }));
  return {
    ...s,
    phase: intro ? "intro" : "show",
    endsAt: now + (intro ? INTRO_MS : SHOW_MS),
    round,
    players,
    entries: Object.fromEntries(
      players
        .filter((p) => !p.gone)
        .map(({ id }) => [
          id,
          {
            triesLeft: TRIES,
            rejected: null,
            fake: null,
            agree: [],
            locked: false,
            ...(dealt[id] && { challenge: dealt[id].challenge }),
          },
        ]),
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
  const deal = isTruths(s) ? dealTruths : dealPod;
  const pods = votingPods(inRound(s), s.settings.podSize, rng).map((ids) => deal(s, ids, rng));
  const { wagers } = planOf(s).mechanics;
  return {
    ...s,
    phase: "build",
    endsAt: now + BUILD_MS,
    pods,
    ballots: Object.fromEntries(
      inRound(s).map((p) => [p.id, { card: null, locked: false, tests: [], ...(wagers && { wager: 0 }) }]),
    ),
  };
}

/** The reveal is over: hand out the points and remember the round. */
function score(s: State): State {
  const { gains } = settleRound(s);
  const truths = isTruths(s);
  const prompt = promptOf(s);
  const cards = s.pods.flatMap((pod) =>
    pod.cards.map((card, i) => ({ card, votes: votersOf(s, pod, i).length, voters: votersOf(s, pod, i) })),
  );
  const fakes = cards.filter(({ card }) => card.kind === "fake");
  // In a truths round these are the disguises, and what everyone was looking for is the lie.
  const written = truths ? cards.filter(({ card }) => card.kind === "true") : fakes;
  const reals = cards.filter(({ card }) => isTarget(card));
  const isIn = (list: typeof cards, id: string) => list.some(({ voters }) => voters.some((v) => v.id === id));
  return {
    ...s,
    gains,
    players: s.players.map((p) => {
      if (!s.entries[p.id]) return p;
      const mine = written.find(({ card }) => card.authors.includes(p.id));
      const fooled = mine?.votes ?? 0;
      return {
        ...p,
        score: p.score + (gains[p.id] ?? 0),
        fooled: p.fooled + fooled,
        wasFooled: p.wasFooled + (s.ballots[p.id]?.card != null && !isIn(reals, p.id) ? 1 : 0),
        found: p.found + (isIn(reals, p.id) ? 1 : 0),
        streak: fooled ? p.streak + 1 : 0,
        best: mine && !truths && fooled > (p.best?.votes ?? 0) ? { text: mine.card.text, votes: fooled } : p.best,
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
        ...(truths && {
          truths: {
            lies: reals.flatMap(({ card: { tamper: t } }) => (t ? [{ text: t.text, was: t.was, say: t.say }] : [])),
            cards: written.map(({ card, votes }) => ({
              text: card.text,
              names: card.authors.flatMap((id) => playerOf(s, id)?.name ?? []),
              votes,
            })),
          },
        }),
      },
    ],
  };
}

/** The next step: another beat, or another phase. Timers, "everyone's done" and the teacher all come here. */
export function next(s: State, ctx: GameContext): State {
  const { now } = ctx;
  const auto = (ms: number) => (s.settings.autoAdvance ? now + ms : null);
  const go = (phase: Phase, endsAt: number | null, from = s): State => {
    const to = { ...from, phase, endsAt };
    return phase === "write" || phase === "vote" ? { ...to, wake: firstWake(to, now) } : to;
  };
  switch (s.phase) {
    case "intro":
      // `beat` says which of this round's new twists is on.
      return s.beat + 1 < planOf(s).intros.length
        ? { ...s, beat: s.beat + 1, endsAt: now + INTRO_MS }
        : go("show", now + SHOW_MS, { ...s, beat: 0 });
    case "stakes":
      return startRound(s, s.round + 1, now);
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
      if (s.round === s.settings.rounds) return go("debrief", null);
      // A last round played for chips gets a look at the standings first.
      return s.round + 1 === s.settings.rounds && s.plan[s.round].mechanics.wagers
        ? go("stakes", now + STAKES_MS)
        : startRound(s, s.round + 1, now);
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
    if (a.type === "swap") return swap(s, player);
    if (a.type !== "submit") return same;
    const prompt = promptOf(s);
    const say = (text: string): GameStep<State> => ({ state: s, effects: [{ type: "note", to: id, text }] });
    const parsed = parseExpr(a.text, { variable: prompt.variable });
    // The student's screen catches this first. Either way it costs nothing.
    if (!parsed.ok) return say(parsed.error);
    const truth = mustParse(prompt.expression, prompt.variable);
    const { text } = render(parsed.expr);
    const { challenge } = entry;
    // The card comes first, so missing it never costs a try.
    if (challenge?.k === "card" && !satisfies(challenge.card, parsed.expr, truth))
      return say(`Your card says: ${CARDS[challenge.card].rule}. That didn't cost a try.`);
    const truths = isTruths(s);
    if (equivalent(parsed.expr, truth) !== truths)
      return save({ triesLeft: entry.triesLeft - 1, rejected: { n: (entry.rejected?.n ?? 0) + 1, text } });
    if (truths && tooClose(parsed.expr, truth)) return say("Too close to the original. Disguise it better!");
    if (text === entry.fake) return same;
    return save({
      fake: text,
      agree: truths ? [] : agreementPoints(truth, parsed.expr, RANGE),
      ...(challenge?.k === "match" && { hit: sameValueAt(parsed.expr, truth, challenge.x0) }),
    });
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
    if (a.type === "wager")
      return !planOf(s).mechanics.wagers || a.chips > s.settings.maxWager || a.chips === ballot.wager
        ? same
        : save({ wager: a.chips });
    if (a.type === "test")
      return ballot.tests.length >= s.settings.tests || ballot.tests.includes(a.x)
        ? same
        : save({ tests: [...ballot.tests, a.x] });
  }
  return same;
}

/** Another card that can be done, once a game. What they've written stays if it fits the new one. */
function swap(s: State, player: Player): GameStep<State> {
  const entry = s.entries[player.id];
  if (player.swapped || entry.challenge?.k !== "card") return { state: s };
  const { card: old } = entry.challenge;
  const prompt = promptOf(s);
  const others = eligibleCards(prompt, planOf(s).kind).filter((c) => c !== old);
  const card = pick(streamFor(`swap:${s.round}:${player.id}`, s.seed), others);
  const read = (text: string) => mustParse(text, prompt.variable);
  const keep = entry.fake !== null && satisfies(card, read(entry.fake), read(prompt.expression));
  return {
    state: {
      ...s,
      players: s.players.map((p) => (p.id === player.id ? { ...p, swapped: true as const } : p)),
      entries: {
        ...s.entries,
        [player.id]: { ...entry, challenge: { k: "card", card }, ...(!keep && { fake: null, agree: [] }) },
      },
    },
  };
}

// ---------- Practice bots ----------

/** When each bot first does something in this step. */
const firstWake = (s: State, now: number): State["wake"] =>
  Object.fromEntries(
    s.players.flatMap((p) => {
      const rng = streamFor(`wake:${s.round}:${s.phase}:${p.id}`, s.seed);
      return p.bot ? [[p.id, now + thinkMs(p.skill, true, rng)]] : [];
    }),
  );
/** Once every student has finished, the bots stop taking their time. */
const HURRY_MS = 5000;

/** Practice bots play through the same views and moves as everyone else. */
function runBots(s: State, ctx: GameContext): State {
  if (s.phase !== "write" && s.phase !== "vote") return s;
  if (!s.players.some((p) => p.bot)) return s;
  const { round, phase } = s;
  const done = phase === "write" ? doneWriting : doneVoting;
  const waited = inRound(s).every((p) => p.bot || !p.here || done(s, p.id)) ? HURRY_MS : 0;
  let out = s;
  for (const bot of s.players) {
    if (!bot.bot || done(s, bot.id) || ctx.now < (s.wake[bot.id] ?? 0) - waited) continue;
    // The last one to finish ends the step, and the others' turns with it.
    if (out.phase !== phase) break;
    const rng = streamFor(`bot:${bot.id}:${round}:${ctx.now}`, s.seed);
    const { skill = "average" } = bot;
    const action = playBot(viewForPlayer(out, bot.id), { ...botOf(bot.seat, s.seed), skill, rng });
    out = { ...out, wake: { ...out.wake, [bot.id]: ctx.now + thinkMs(skill, false, rng) } };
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
    case "swap":
      return { type: a.type, round };
    case "vote":
      return whole(a.card, 0, 20) ? { type: "vote", round, card: a.card } : null;
    case "wager":
      return whole(a.chips, 0, MAX_WAGER) ? { type: "wager", round, chips: a.chips } : null;
    case "test":
      return whole(a.x, RANGE[0], RANGE[1]) ? { type: "test", round, x: a.x + 0 } : null;
    default:
      return null;
  }
}
