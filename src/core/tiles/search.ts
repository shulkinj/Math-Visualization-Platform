import { displayValue } from "./system";
import { len } from "./len";
import { equal, fromCounts, multiply } from "./poly";
import type { Counts, Len, TileSystem } from "./types";

export interface Rectangle {
  w: Len;
  h: Len;
}

/**
 * Every rectangle the tiles could make: side lengths with whole coefficients
 * from 0 to maxCoef whose product is the tiles' total area. Unordered (each
 * rectangle once, the wider side as w), most square first. Empty if none.
 *
 * Any such pair of sides can actually be tiled (one tile per partial product),
 * so this is exactly the set of possible rectangles, up to maxCoef. Raise
 * maxCoef for big collections: a pool with 16 unit tiles may need a side of 16.
 */
export function findRectangles(counts: Counts, system: TileSystem, maxCoef = 6): Rectangle[] {
  const target = fromCounts(counts, system);
  if (Object.keys(target).length === 0) return [];
  const syms = system.basis;
  const lens: Len[] = [];
  const coefs = new Array<number>(syms.length).fill(0);
  const walk = (i: number) => {
    if (i === syms.length) {
      if (coefs.some((c) => c > 0)) lens.push(len(Object.fromEntries(syms.map((s, j) => [s, coefs[j]]))));
      return;
    }
    for (let c = 0; c <= maxCoef; c++) {
      coefs[i] = c;
      walk(i + 1);
    }
  };
  walk(0);

  const out: Rectangle[] = [];
  for (let i = 0; i < lens.length; i++)
    for (let j = i; j < lens.length; j++) {
      if (!equal(multiply(lens[i], lens[j]), target)) continue;
      const [w, h] =
        displayValue(system, lens[i]) >= displayValue(system, lens[j]) ? [lens[i], lens[j]] : [lens[j], lens[i]];
      out.push({ w, h });
    }
  const squareness = (r: Rectangle) => displayValue(system, r.w) / displayValue(system, r.h);
  return out.sort((a, b) => squareness(a) - squareness(b));
}
