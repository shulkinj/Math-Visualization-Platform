/** Lays out one pod's cards. Whatever is missing, the game fills in with its own. */
import { shuffle } from "../../core/math";
import { agreementPoints, equivalent, mustParse, render, type Expr } from "../../core/math/expr";
import { goodDisguises, lookOf, plantLie } from "./disguise";
import { wrongGuess } from "./mutate";
import { flagFor, promptOf, RANGE, type Card, type Pod, type State } from "./state";

/** Everyone needs two cards they may wrongly vote for, which can take more when teammates share a pod. */
const isEnough = (s: State, players: string[], others: Card[]) =>
  others.length + 1 >= Math.min(s.settings.minOptions, s.settings.maxOptions) &&
  players.every((id) => others.filter((c) => !flagFor(s, id, c)).length >= 2);

/** The truth, the players' fakes, and the game's own fakes if there are too few. */
export function dealPod(s: State, players: string[], rng: () => number): Pod {
  const prompt = promptOf(s);
  const { maxOptions, houseFakes } = s.settings;
  const read = (text: string) => mustParse(text, prompt.variable);
  const truth = read(prompt.expression);
  const mistakes = prompt.mistakes.map((m) => read(m.expr));
  const cardFor = (kind: Card["kind"], text: string, e: Expr, authors: string[] = []): Card => ({
    text,
    kind,
    authors,
    mistake: kind === "real" ? -1 : mistakes.findIndex((m) => equivalent(m, e)),
    agree: kind === "real" ? [] : agreementPoints(truth, e, RANGE),
  });

  // Fakes that mean the same thing become one card, written the way whoever comes first in a shuffle wrote it.
  const groups: { e: Expr; text: string; authors: string[] }[] = [];
  for (const id of shuffle(rng, players)) {
    const text = s.entries[id]?.fake;
    if (!text) continue;
    const e = read(text);
    const twin = groups.find((g) => equivalent(g.e, e));
    if (twin) twin.authors.push(id);
    else groups.push({ e, text, authors: [id] });
  }
  // They are already in a random order, so the first ones are a random choice.
  const kept = groups.slice(0, maxOptions - 1);
  const others = kept.map((g) => cardFor("fake", g.text, g.e, g.authors));

  if (houseFakes) {
    const used: Expr[] = [truth, ...groups.map((g) => g.e)];
    const list = shuffle(
      rng,
      prompt.mistakes.map((m) => m.expr),
    );
    while (others.length + 1 < maxOptions && !isEnough(s, players, others)) {
      const text = list.shift() ?? wrongGuess(rng, prompt.expression, prompt.variable, used);
      if (text === null) break;
      const e = read(text);
      if (used.some((o) => equivalent(o, e))) continue;
      used.push(e);
      others.push(cardFor("house", text, e));
    }
  }

  const cards = shuffle(rng, others);
  cards.splice(Math.floor(rng() * (cards.length + 1)), 0, cardFor("real", prompt.answer, truth));
  return { players, cards, omitted: groups.slice(kept.length).map(({ authors, text }) => ({ authors, text })) };
}

/** Two Truths and a Lie: the pod's disguises, all true, and one planted lie. */
export function dealTruths(s: State, players: string[], rng: () => number): Pod {
  const { expression, variable } = promptOf(s);
  const { maxOptions, houseFakes } = s.settings;
  const prompt = mustParse(expression, variable);
  const look = (text: string) => lookOf(mustParse(text, variable));

  // The same disguise twice is one card, and everyone who wrote it gets the points.
  const groups = new Map<string, { text: string; authors: string[] }>();
  for (const id of shuffle(rng, players)) {
    const text = s.entries[id]?.fake;
    if (!text) continue;
    const twin = groups.get(look(text));
    if (twin) twin.authors.push(id);
    else groups.set(look(text), { text, authors: [id] });
  }
  const all = [...groups.values()];
  const kept = all.slice(0, maxOptions - 1);
  const card = (text: string, authors: string[]): Card => ({ text, kind: "true", authors, mistake: -1, agree: [] });
  const trues = kept.map((g) => card(g.text, g.authors));
  if (houseFakes) {
    const spare = shuffle(rng, goodDisguises(prompt, variable)).filter((e) => !groups.has(lookOf(e)));
    while (trues.length + 1 < maxOptions && !isEnough(s, players, trues) && spare.length)
      trues.push(card(render(spare.pop()!).text, []));
  }

  const elsewhere = Object.entries(s.entries).flatMap(([id, e]) => (e.fake && !players.includes(id) ? [e.fake] : []));
  const shown = [...trues.map((c) => c.text), ...all.slice(kept.length).map((g) => g.text)];
  const tamper = plantLie(shown, elsewhere, prompt, variable, rng);
  const cards = shuffle(rng, trues);
  cards.splice(Math.floor(rng() * (cards.length + 1)), 0, { ...card(tamper.text, []), kind: "lie", tamper });
  return { players, cards, omitted: all.slice(kept.length).map(({ authors, text }) => ({ authors, text })) };
}
