/**
 * What the class is told when a twist first appears. The words are fixed, but every example is worked out and checked
 * by the same code that runs the game, so an explainer can't teach something the game would mark wrong.
 */
import { add, equivalent, evaluate, fromPoly, mul, mustParse, num, qText, render, sub, toPoly, variable } from "../../core/math/expr"; // prettier-ignore
import { CARDS, countTerms, findSatisfier, hitsTarget, satisfies, type Task } from "./challenges";
import { goodDisguises, tamperings } from "./disguise";
import type { MechanicId } from "./schedule";
import { settleChips } from "./settle";
import { POINTS } from "./state";

export interface Show {
  text: string;
  tone?: "good" | "bad";
  note?: string;
  /** The tampered part, for highlighting. */
  path?: string | null;
}

export interface Intro {
  id: MechanicId;
  title: string;
  icon: string;
  /** Three steps, shown one after another. */
  beats: { say: string; show: Show[] }[];
  /** The fine print, for "How this twist works". */
  rules: string[];
}

function must<T>(value: T | null | undefined | false, what: string): T {
  if (!value) throw new Error(`No example for ${what}`);
  return value;
}

const PROMPT = "3(x - 2)";
const task: Task = { expression: PROMPT, variable: "x", mistakes: [] };
const truth = mustParse(PROMPT);
const prompt = render(truth).text;

const MAKE: Record<MechanicId, () => Intro> = {
  matchPoint() {
    const x0 = 2;
    // The truth plus x(x − 2), which is 0 at the target.
    const made = fromPoly(toPoly(add(truth, mul(variable(), sub(variable(), num(x0))))));
    const fake = must(hitsTarget(made, truth, x0) && render(made).text, "match-point");
    const value = qText(evaluate(truth, x0));
    const miss = render(must(!hitsTarget(mustParse("3x - 2"), truth, x0) && mustParse("3x - 2"), "a miss")).text;
    return {
      id: "matchPoint",
      title: "Match-Point",
      icon: "🎯",
      beats: [
        { say: `You get a secret target, like x = ${x0}. There, the real one is ${value}.`, show: [{ text: prompt, note: `is ${value} at x = ${x0}` }] }, // prettier-ignore
        {
          say: `Write a fake that is also ${value} there.`,
          show: [
            { text: fake, tone: "good", note: `is ${qText(evaluate(made, x0))} at x = ${x0}, and still a fake` },
            { text: miss, tone: "bad", note: `is ${qText(evaluate(mustParse("3x - 2"), x0))} at x = ${x0}` },
          ],
        },
        { say: `Then you're a Perfect Liar: ${POINTS.fool + POINTS.liar} points for each person you fool, not ${POINTS.fool}.`, show: [] }, // prettier-ignore
      ],
      rules: [
        `Hint: add something that becomes 0 at your target. At x = ${x0}, that could be (x − ${x0}).`,
        "It's a bonus. Any fake still counts, whether or not it hits the target.",
        "Nobody else knows your target until the reveal.",
      ],
    };
  },
  constraints() {
    const card = "three";
    const fits = must(findSatisfier(card, task), "a constraint card");
    const plain = mustParse("3x - 2");
    must(!satisfies(card, plain, truth) && !equivalent(mustParse(fits), truth), "a card that isn't met");
    return {
      id: "constraints",
      title: "Constraint Cards",
      icon: "🃏",
      beats: [
        { say: `You get a secret card with a rule, like “${CARDS[card].rule.toLowerCase()}”.`, show: [] },
        {
          say: "What you write has to follow it.",
          show: [
            { text: fits, tone: "good", note: `${countTerms(mustParse(fits))} terms` },
            { text: render(plain).text, tone: "bad", note: `${countTerms(plain)} terms` },
          ],
        },
        { say: "Missing the rule never costs a try. Stuck? Swap your card once a game.", show: [] },
      ],
      rules: [
        "Terms count the way you write them: 3x − 2 + 0 has three.",
        "A Wild card has no rule.",
        "Every card dealt can be done for the expression on the board.",
      ],
    };
  },
  wagers() {
    const start = { you: 6, author: 6 };
    const bet = (right: boolean) =>
      settleChips(start, [{ id: "you", chips: 3, right, authors: right ? [] : ["author"] }]).scores;
    const [won, lost] = [bet(true), bet(false)];
    return {
      id: "wagers",
      title: "Wagers",
      icon: "🪙",
      beats: [
        { say: "Bet chips on your vote. No chips is fine, too.", show: [] },
        { say: `Bet 3 and be right: you win 3. ${start.you} points become ${won.you}.`, show: [] },
        {
          say: `Bet 3 and be wrong: ${start.you} points become ${lost.you}, and whoever fooled you goes from ${start.author} to ${lost.author}.`,
          show: [],
        },
      ],
      rules: [
        `First, points for the round: ${POINTS.fool} for each person you fool, ${POINTS.liar} more each for a Perfect Liar, and ${POINTS.truth} for picking the right card.`,
        "Next, the last round doubles those points. Chips are never doubled.",
        "Last, the bets. If several people wrote the card, they split your chips. Chips lost on the game's own cards disappear.",
        "You can't drop below 0.",
      ],
    };
  },
  truths() {
    const all = goodDisguises(truth, "x");
    const good = must(
      all.find((e) => e.k === "div"),
      "a disguise",
    );
    const lie = must(
      tamperings(good, "x").find((t) => t.kind === "sign"),
      "a tampered card",
    );
    must(equivalent(good, truth) && !equivalent(mustParse(lie.text), truth), "a true card and a false one");
    return {
      id: "truths",
      title: "Two Truths and a Lie",
      icon: "🕵️",
      beats: [
        { say: "This time, write something TRUE that looks different.", show: [{ text: prompt }, { text: render(good).text, tone: "good", note: "always equal" }] }, // prettier-ignore
        { say: "The game takes one true card and changes one thing.", show: [{ text: lie.text, tone: "bad", path: lie.path, note: lie.say }] }, // prettier-ignore
        { say: `Find the imposter for ${POINTS.truth} points. Get ${POINTS.fool} for each person who wrongly accuses your card.`, show: [] }, // prettier-ignore
      ],
      rules: [
        "Something that isn't equal costs a try. You have 3.",
        "Tiny changes, like adding 0 or switching the order, are too close to the original. They don't cost a try.",
        "You can't accuse your own card or a teammate's.",
      ],
    };
  },
};

const made = new Map<MechanicId, Intro>();
export function introFor(id: MechanicId): Intro {
  const intro = made.get(id) ?? MAKE[id]();
  made.set(id, intro);
  return intro;
}
