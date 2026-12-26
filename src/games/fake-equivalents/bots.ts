/**
 * Practice bots and the simulator's bots. Like the ones in Slope Snipers, each is a function of its own player view
 * and some seeded chance, so it knows no more than a student in its seat would. What it knows about mistakes
 * comes from the public prompt bank, looked up by the expression on show, and only for writing.
 */
import { mulberry32, pick, streamFor } from "../../core/math";
import { mustParse, render } from "../../core/math/expr";
import { BANK, type Mistake } from "./bank";
import { findSatisfier, matchFake, type Task } from "./challenges";
import { goodDisguises, NEAR_TWIN, editDistance } from "./disguise";
import { guessFake } from "./mutate";
import type { Action } from "./rules";
import type { PlayerView } from "./views";

export const SKILLS = ["novice", "average", "sharp"] as const;
export type Skill = (typeof SKILLS)[number];

/** What makes two bots of the same skill different. */
export interface Style {
  /** Which of a prompt's mistakes it tends to make, from 0 to 1 along the list. */
  habit: number;
  /** How keen it is to test numbers, from 0 to 1. */
  curious: number;
  /** How much it likes to bet, from 0 to 1. */
  bold: number;
}

export interface Bot extends Style {
  skill: Skill;
  rng: () => number;
}

/** The bot in this seat. Skills go round, so any few bots are a mix. */
export function botOf(seat: number, seed: number): Style & { skill: Skill } {
  const rng = streamFor(`style:${seat}`, seed);
  const offset = Math.floor(mulberry32(seed)() * 3);
  return { skill: SKILLS[(seat + offset) % 3], habit: rng(), curious: rng(), bold: rng() };
}

/** How long before a practice bot acts, on the game's clock. Never at once, and sharp ones aren't always first. */
export function thinkMs(skill: Skill = "average", first: boolean, rng: () => number): number {
  const slow = { novice: 1.15, average: 1, sharp: 0.9 }[skill];
  // Two numbers added together, so most bots are near the middle and a few are quick or slow.
  const spread = (rng() + rng()) / 2;
  return Math.round(slow * (first ? 2500 + spread * 8000 : 1000 + spread * 2200));
}

/** How often each skill does something the clever way. */
const CHANCE = {
  /** Aims for its match-point target. */
  aim: { novice: 0.1, average: 0.5, sharp: 0.95 },
  /** Reads its card before writing. */
  readCard: { novice: 0.5, average: 0.85, sharp: 1 },
  /** Gets the algebra right when disguising the prompt. */
  careful: { novice: 0.65, average: 0.88, sharp: 0.98 },
  /** Knows a classic mistake, instead of making something up. */
  classic: { novice: 0.35, average: 0.65, sharp: 0.85 },
} satisfies Record<string, Record<Skill, number>>;

const tidy = (text: string, variable: string) => render(mustParse(text, variable)).text;
/** Prompts as they appear on screen, with their classic mistakes. */
const KNOWN = new Map<string, Mistake[]>(
  BANK.map((p) => [tidy(p.expression, p.variable ?? "x"), p.mistakes.map((m) => ({ ...m, expr: tidy(m.expr, p.variable ?? "x") }))]), // prettier-ignore
);

export function playBot(v: PlayerView, bot: Bot): Action | null {
  if (v.write && !v.write.done) return write(v, v.write, bot);
  if (v.vote && !v.vote.locked) return vote(v, v.vote, bot);
  return null;
}

/** For the platform, which passes only the view. The seat decides what sort of bot it is. */
export const botAction = (v: PlayerView, rng: () => number): Action | null =>
  playBot(v, { ...botOf(v.me.seat, 0), rng });

// ---------- Writing ----------

function write(v: PlayerView, w: NonNullable<PlayerView["write"]>, bot: Bot): Action {
  const { round } = v;
  const { skill, rng } = bot;
  if (w.fake) return { type: "lock", round };
  const { challenge } = w;
  if (challenge?.k === "card" && challenge.canSwap && challenge.card !== "wild" && rng() < 0.12)
    return { type: "swap", round };
  const submit = (text: string): Action => ({ type: "submit", round, text });
  const { text: expression, variable } = v.prompt;
  const task: Task = { expression, variable, mistakes: KNOWN.get(expression) ?? [] };

  if (challenge?.k === "card" && rng() < CHANCE.readCard[skill]) {
    const fits = findSatisfier(challenge.card, task, v.truths ? "truths" : "fake", rng);
    // Even with the card in mind, a disguise can go wrong.
    if (fits && (!v.truths || rng() < CHANCE.careful[skill])) return submit(fits);
  }
  if (v.truths) {
    if (rng() > CHANCE.careful[skill]) return submit(guessFake(rng, expression, variable));
    return submit(render(pick(rng, goodDisguises(mustParse(expression, variable), variable))).text);
  }
  if (challenge?.k === "match" && rng() < CHANCE.aim[skill])
    return submit(matchFake(task, challenge.x0, pick(rng, [1, -1, 2, -2])));
  if (task.mistakes.length && rng() < CHANCE.classic[skill]) {
    // Mostly its favorite mistake, sometimes a neighbor.
    const at = bot.habit * task.mistakes.length + (rng() - 0.5) * 1.5;
    return submit(task.mistakes[Math.max(0, Math.min(task.mistakes.length - 1, Math.floor(at)))].expr);
  }
  return submit(guessFake(rng, expression, variable));
}

// ---------- Voting ----------

/** Numbers that tell cards apart. Fakes often match at 0, 1 and 2, so sharp bots stay away from those. */
const TELLING = [-5, -4, -3, 3, 4, 5];
const EASY = [0, 1, 2, 3];

function vote(v: PlayerView, b: NonNullable<PlayerView["vote"]>, bot: Bot): Action | null {
  const { round } = v;
  const { skill, rng } = bot;
  const open = b.cards.flatMap((c, i) => (c.flag ? [] : [i]));
  if (!open.length) return null;
  const alike = (i: number) => b.tests.every((t) => t.cards[i] === t.prompt);
  // The one to find: always equal in a fake round, and ever different in a truths round.
  const suspects = open.filter((i) => alike(i) !== !!v.truths);
  const sure = v.truths ? suspects.length > 0 && b.tests.length > 0 : suspects.length === 1;
  const maybe = suspects.length ? suspects : open;

  if (b.card === null && b.testsLeft > 0 && !sure && wantsTest(b.tests.length, bot)) {
    const tried = new Set(b.tests.map((t) => t.x));
    const xs = (skill === "sharp" ? TELLING : EASY).filter((x) => !tried.has(x));
    if (xs.length) return { type: "test", round, x: pick(rng, xs) };
  }
  if (b.card === null)
    return { type: "vote", round, card: skill === "novice" ? hunch(v, b, maybe, rng) : pick(rng, maybe) };
  if (b.wager) {
    const { chips, max } = b.wager;
    const chance = b.tests.length || skill !== "novice" ? 1 / maybe.length : 0;
    const want =
      skill === "novice"
        ? // Too much or too little, whatever they know.
          rng() < 0.6 && chips === 0
          ? Math.round(rng() * max)
          : chips
        : chance >= 0.99
          ? max
          : Math.round(max * chance * (skill === "sharp" ? 0.6 : 0.4 + bot.bold * 0.8));
    if (want !== chips) return { type: "wager", round, chips: Math.min(max, want) };
  }
  return { type: "lockVote", round };
}

function wantsTest(done: number, { skill, curious, rng }: Bot): boolean {
  if (skill === "sharp") return true;
  if (skill === "average") return done === 0 && rng() < 0.6 + 0.4 * curious;
  return done === 0 && rng() < 0.3 * curious;
}

/** A novice goes for what looks right: something about as long as the prompt, with the same sorts of symbols. */
function hunch(v: PlayerView, b: NonNullable<PlayerView["vote"]>, from: number[], rng: () => number): number {
  const strange = from.map((i) => Math.max(NEAR_TWIN, editDistance(b.cards[i].text, v.prompt.text)));
  // The likeliest card is the most familiar one, or the strangest when looking for an imposter.
  const weights = strange.map((d) => (v.truths ? d : 1 / d));
  let at = rng() * weights.reduce((a, c) => a + c, 0);
  return from[weights.findIndex((w) => (at -= w) < 0)] ?? from[0];
}
