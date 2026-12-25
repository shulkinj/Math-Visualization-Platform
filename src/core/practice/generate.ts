import { shuffle } from "../math/random";

/**
 * `count` items that differ from each other where possible: draws until it has enough, and repeats one only when
 * `draw` keeps giving the same few. `draw(i)` makes a candidate for place i, or null if it didn't work out.
 */
export function drawDistinct<T>(count: number, draw: (index: number) => T | null): T[] {
  const out: T[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < count; i++) {
    let spare: T | null = null;
    for (let tries = 0; ; tries++) {
      const item = draw(i);
      if (item !== null) {
        spare = item;
        if (!seen.has(JSON.stringify(item))) break;
      }
      if (tries >= 200 && spare !== null) break;
      if (tries > 5000) throw new Error("This level's rules leave no problems to choose from");
    }
    seen.add(JSON.stringify(spare));
    out.push(spare!);
  }
  return out;
}

/** `count` kinds in a random order, sharing the places out evenly, so no single answer is right for the whole set. */
export const evenMix = <T>(rand: () => number, kinds: readonly T[], count: number): T[] => {
  const order = shuffle(rand, kinds);
  return shuffle(
    rand,
    Array.from({ length: count }, (_, i) => order[i % order.length]),
  );
};
