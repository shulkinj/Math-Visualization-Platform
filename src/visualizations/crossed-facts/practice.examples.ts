import { definePracticeExamples } from "../../core/practice";
import type { Crossing } from "./logic";
import practice from "./practice";

/*
 * practice.ts reads the total's place from the signs. This doesn't: it takes any third number the ones showing could
 * make, puts the three numbers in the empty squares in every possible way, and keeps what follows the rules.
 */
interface Read {
  sign: string;
  /** Places among the number squares, with the answer last. */
  places: number[];
}
function reading({ cols, statements }: Crossing): Read[] {
  const cells = statements.map(({ at, down }) => [0, 1, 2].map((i) => at + i * (down ? cols : 1)));
  const squares = [...new Set(cells.flat())].sort((a, b) => a - b);
  return statements.map(({ sign, first }, i) => {
    const places = cells[i].map((c) => squares.indexOf(c));
    return { sign, places: first ? [places[1], places[2], places[0]] : places };
  });
}

/** Taking away and dividing are checked by undoing them. */
function works(sign: string, a: number, b: number, c: number): boolean {
  if (sign === "-") return c + b === a;
  if (sign === "/") return c * b === a;
  return sign === "+" ? c - b === a : c / b === a;
}

const spread = (three: readonly number[], empty: number): number[][] =>
  empty ? spread(three, empty - 1).flatMap((l) => three.map((n) => [...l, n])) : [[]];
const put = (given: readonly (number | null)[], numbers: readonly number[]) => {
  let i = 0;
  return given.map((n) => n ?? numbers[i++]);
};

function kindOf(read: readonly Read[], all: readonly number[]) {
  const at = read.map(({ sign, places: [a, b, c] }) => ({ sign, a: all[a], b: all[b], c: all[c] }));
  const good = at.filter((s) => works(s.sign, s.a, s.b, s.c));
  return {
    right: good.length === 4 && new Set(at.map((s) => [s.sign, s.a, s.b].join())).size === 4 && new Set(all).size === 3,
    backward: at.some((s) => "-/".includes(s.sign) && !works(s.sign, s.a, s.b, s.c) && works(s.sign, s.b, s.a, s.c)),
    twice: good.some((s, i) => good.some((o, j) => j > i && o.sign === s.sign && o.a === s.a && o.b === s.b)),
  };
}

const known = new WeakMap<Crossing, { read: Read[]; found: number[][]; family: number[]; showing: number[] }>();
function study(grid: Crossing) {
  const before = known.get(grid);
  if (before) return before;
  const read = reading(grid);
  const showing = [...new Set(grid.given.filter((n) => n !== null))];
  const times = grid.statements.some((s) => s.sign === "x");
  const thirds =
    showing.length === 3
      ? [showing[2]]
      : showing.flatMap((x, i) => {
          const y = showing[1 - i];
          return times ? [x * y, x / y] : [x + y, x - y];
        });
  const families = [...new Set(thirds)]
    .filter((n) => Number.isInteger(n) && n !== 0 && (showing.length === 3 || !showing.includes(n)))
    .map((n) => [...showing.slice(0, 2), n]);
  const empty = grid.given.filter((n) => n === null).length;
  const found = families.flatMap((three) => spread(three, empty).filter((l) => kindOf(read, put(grid.given, l)).right));
  const made = { read, found, family: found[0] ? [...new Set(put(grid.given, found[0]))] : [], showing };
  known.set(grid, made);
  return made;
}

const RULES: Record<number, { showing: number; numbers: number; signs: string; fits: (n: number[]) => boolean }> = {
  1: { showing: 5, numbers: 3, signs: "++--", fits: (n) => Math.min(...n) > 0 && Math.max(...n) <= 20 },
  2: { showing: 4, numbers: 2, signs: "++--", fits: (n) => Math.min(...n) > 0 && Math.max(...n) <= 100 },
  3: { showing: 3, numbers: 2, signs: "++--", fits: (n) => Math.min(...n) > 0 && Math.max(...n) <= 999 },
  4: {
    showing: 4,
    numbers: 2,
    signs: "//xx",
    fits: (n) => [...n].sort((a, b) => a - b).every((x, i) => x >= 2 && x <= (i < 2 ? 12 : 144)),
  },
  5: { showing: 3, numbers: 2, signs: "++--", fits: (n) => Math.min(...n) < 0 && n.every((x) => Math.abs(x) < 40) },
};

export default definePracticeExamples(practice, {
  solve: (grid) => ({ numbers: study(grid).found[0] }),

  wrong(grid) {
    const { read, found, family, showing } = study(grid);
    const [right] = found;
    const out: { response: { numbers: number[] }; mistake: string | null }[] = [];
    const third = family.find((n) => !showing.includes(n));
    const [x, y] = showing;
    const tempting: number[] = [];
    if (third !== undefined) {
      const [join, undo] = grid.statements.some((s) => s.sign === "x")
        ? [x * y, [x / y, y / x]]
        : [x + y, [x - y, y - x]];
      const isTotal = third === join;
      tempting.push(...(isTotal ? undo : [join]).filter((n) => Number.isInteger(n) && !family.includes(n)));
      for (const n of tempting)
        out.push({
          response: { numbers: right.map((r) => (r === third ? n : r)) },
          mistake: isTotal ? "undid-to-find-the-total" : "joined-to-find-a-part",
        });
    }
    // One square with a number from nowhere. Its old number is still somewhere else.
    const spare = right.findIndex((n, i) => right.includes(n, i + 1) || showing.includes(n));
    if (spare >= 0 && !tempting.includes(1777))
      out.push({
        response: { numbers: right.map((n, i) => (i === spare ? 1777 : n)) },
        mistake: "used-a-fourth-number",
      });
    // The right three numbers in the wrong squares.
    const seen = new Set<string | null>();
    for (const l of spread(family, right.length)) {
      const kind = kindOf(read, put(grid.given, l));
      if (kind.right) continue;
      const mistake = kind.backward ? "took-away-backward" : kind.twice ? "wrote-a-fact-twice" : null;
      if (seen.has(mistake)) continue;
      seen.add(mistake);
      out.push({ response: { numbers: l }, mistake });
      if (seen.size === 3) break;
    }
    out.push({ response: { numbers: [...right, right[0]].slice(0, 9) }, mistake: null });
    return out;
  },

  misfit(grid, level) {
    const rules = RULES[level];
    const { read, found, family, showing } = study(grid);
    if (found.length !== 1) return `${found.length} answers`;
    if (family.length !== 3 || !rules.fits(family)) return "numbers out of range";
    if (grid.given.filter((n) => n !== null).length !== rules.showing) return "the wrong number of squares showing";
    if (showing.length !== rules.numbers) return "the wrong numbers showing";
    if (
      grid.statements
        .map((s) => s.sign)
        .sort()
        .join("") !== rules.signs
    )
      return "the wrong signs";
    const rows = grid.statements.map((s) => (s.down ? `d${s.at % grid.cols}` : `a${Math.floor(s.at / grid.cols)}`));
    if (new Set(rows).size !== 4) return "two statements in one line";
    if (
      grid.cols > 4 ||
      grid.statements.some((s) =>
        s.down ? s.at + 2 * grid.cols >= 4 * grid.cols : (s.at % grid.cols) + 2 >= grid.cols,
      )
    )
      return "too big for the grid";
    if (read.some((s) => !read.some((o) => o !== s && o.places.some((p) => s.places.includes(p)))))
      return "a statement by itself";
    if (level !== 3 && grid.statements.some((s) => s.first)) return "a statement that starts with its answer";
    if (grid.tray.length < 5 || grid.tray.length > 6 || new Set(grid.tray).size !== grid.tray.length)
      return "the wrong size of tray";
    return family.every((n) => grid.tray.includes(n)) ? null : "a tray without the right numbers";
  },
});
