import { definePracticeExamples } from "../../core/practice";
import type { Errands } from "./logic";
import practice from "./practice";

/*
 * practice.ts follows one route at a time. This works forward a whole step at a time instead: for each set of circles
 * landed on so far and the circle it ended on, how many ways there are to do it.
 */
const place = (size: number, s: number) => [Math.floor(s / size), s % size];
const apart = (size: number, a: number, b: number) => {
  const [[r1, c1], [r2, c2]] = [place(size, a), place(size, b)];
  return (r1 - r2) ** 2 + (c1 - c2) ** 2 === 5; // only a knight's move is √5 long
};

interface Reached {
  mask: number;
  at: number;
  ways: number;
  /** One way to do it. */
  path: number[];
}

function count({ size, knight, circles, last }: Errands) {
  const n = circles.length;
  const near = [knight, ...circles].map((a) => circles.flatMap((b, j) => (apart(size, a, b) ? [j] : [])));
  const end = last === undefined ? -1 : circles.indexOf(last);
  let now: Reached[] = [{ mask: 0, at: -1, ways: 1, path: [] }];
  let deadEnds = 0;
  for (let step = 1; step <= n; step++) {
    const next = new Map<number, Reached>();
    for (const r of now) {
      const on = near[r.at + 1].filter((j) => !(r.mask & (1 << j)) && (j !== end || step === n));
      if (on.length === 0) deadEnds += r.ways;
      for (const j of on) {
        const mask = r.mask | (1 << j);
        const key = mask * n + j;
        const same = next.get(key);
        if (same) same.ways += r.ways;
        else next.set(key, { mask, at: j, ways: r.ways, path: [...r.path, circles[j]] });
      }
    }
    now = [...next.values()];
  }
  return { ways: now.reduce((sum, r) => sum + r.ways, 0), deadEnds, paths: now.map((r) => r.path) };
}

const SHAPE: Record<number, [size: number, circles: number, marked: boolean]> = {
  1: [4, 5, true],
  2: [5, 7, true],
  3: [5, 8, false],
  4: [5, 12, false],
  5: [5, 8, false],
};

export default definePracticeExamples(practice, {
  solve(p) {
    const { paths } = count(p);
    return paths.length ? { path: paths[0] } : { cannot: true };
  },

  wrong(p) {
    const { paths } = count(p);
    const far = p.circles.find((c) => !apart(p.size, p.knight, c));
    const near = p.circles.find((c) => apart(p.size, p.knight, c))!;
    if (!paths.length)
      return [
        { response: { path: [near] }, mistake: "missed-that-it-cannot-be-done" },
        ...(far === undefined ? [] : [{ response: { path: [far] }, mistake: "made-a-move-knights-cannot" }]),
      ];
    const [route] = paths;
    const [first, second, ...rest] = route;
    // Any way through that ends somewhere else.
    const other =
      p.last === undefined ? undefined : count({ ...p, last: undefined }).paths.find((q) => q.at(-1) !== p.last);
    return [
      // Moves alternate between light and dark, so swapping two in a row always breaks one.
      { response: { path: [second, first, ...rest] }, mistake: "made-a-move-knights-cannot" },
      { response: { path: route.slice(0, -1) }, mistake: "left-a-circle-behind" },
      { response: { cannot: true }, mistake: "said-it-cannot-be-done" },
      { response: { path: [first, second, first] }, mistake: null },
      ...(other ? [{ response: { path: other }, mistake: "ended-on-another-circle" }] : []),
    ];
  },

  misfit(p, level) {
    const [size, circles, marked] = SHAPE[level];
    const squares = [p.knight, ...p.circles];
    if (p.size !== size || p.circles.length !== circles) return "the wrong size";
    if (new Set(squares).size !== squares.length || squares.some((s) => s < 0 || s >= size * size))
      return "bad squares";
    if (p.circles.some((c, i) => i > 0 && c < p.circles[i - 1])) return "the order gives the route away";
    if (marked !== (p.last !== undefined) || (marked && !p.circles.includes(p.last!))) return "marks the wrong circle";
    if (!!p.maybe !== (level === 5)) return "asks the wrong question";
    const { ways, deadEnds } = count(p);
    if (ways === 1) {
      if (level === 1 && deadEnds > 2) return "too many dead ends";
      if (level === 2 && (deadEnds < 1 || deadEnds > 6)) return `${deadEnds} dead ends`;
      if (level === 3 && deadEnds < 3) return "too few dead ends";
      if (level === 4 && deadEnds < 10) return "too few dead ends";
      return null;
    }
    if (ways > 1 || level !== 5) return `${ways} routes`;
    const lines = squares.map((a) => squares.filter((b) => apart(size, a, b)).length);
    if (lines.includes(0)) return "a square has no line, so it's too obvious";
    const dark = p.circles.filter((c) => place(size, c)[0] % 2 !== place(size, c)[1] % 2).length;
    if (dark === 4 && lines.slice(1).filter((n) => n === 1).length < 2) return "no reason a student could find";
    return null;
  },
});
