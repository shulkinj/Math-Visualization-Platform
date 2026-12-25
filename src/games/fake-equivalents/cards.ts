/** Lays out one pod's cards: the truth, the players' fakes, and the game's own fakes if there are too few. */
import { shuffle } from "../../core/math";
import { agreementPoints, equivalent, mustParse, type Expr } from "../../core/math/expr";
import { wrongGuess } from "./mutate";
import { flagFor, promptOf, RANGE, type Card, type Pod, type State } from "./state";

export function dealPod(s: State, players: string[], rng: () => number): Pod {
  const prompt = promptOf(s);
  const { minOptions, maxOptions, houseFakes } = s.settings;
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
    // Everyone needs two wrong cards they may vote for, which can take more when teammates share a pod.
    const enough = () =>
      others.length + 1 >= Math.min(minOptions, maxOptions) &&
      players.every((id) => others.filter((c) => !flagFor(s, id, c)).length >= 2);
    while (others.length + 1 < maxOptions && !enough()) {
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
