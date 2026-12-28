import { definePracticeExamples } from "../../core/practice";
import type { Fact, Sums } from "./logic";
import practice from "./practice";

/*
 * practice.ts tests every pair. This looks from the other side, as the Learn page teaches: for each number, whether
 * its distance from another (or how many times another goes into it) is in the group too.
 */
function answers(group: readonly number[], times: boolean): Fact[] {
  const found: Fact[] = [];
  group.forEach((made, m) =>
    group.forEach((part, a) => {
      const b = group.indexOf(times ? made / part : made - part);
      if (a !== m && b !== m && b > a) found.push([m, a, b]);
    }),
  );
  return found;
}

const only = (p: Sums): Fact[] => {
  const four = p.groups.map((g) => answers(g, !!p.times)[0]);
  const last = four.map(([made], g) => p.groups[g][made]);
  return [...four, answers(last, false)[0]];
};

const RULES: Record<number, [from: number, to: number]> = {
  1: [1, 20],
  2: [1, 50],
  3: [1, 99],
  4: [-15, 15],
  5: [2, 72],
};

/** All ways to choose three different places. */
const threes = (n: number): Fact[] => {
  const places = Array.from({ length: n }, (_, i) => i);
  return places.flatMap((m) =>
    places.flatMap((a) => places.flatMap((b) => (a < b && m !== a && m !== b ? [[m, a, b] as Fact] : []))),
  );
};

export default definePracticeExamples(practice, {
  solve: (p) => ({ facts: only(p) }),

  wrong(p) {
    const facts = only(p);
    const [group] = p.groups;
    const [made, a, b] = facts[0];
    const instead = (g: number, fact: Fact, mistake: string | null) => ({
      response: { facts: facts.map((f, i) => (i === g ? fact : f)) },
      mistake,
    });
    /** What someone who doesn't see minus signs would call true, though it isn't. */
    const blind = (f: Fact) => {
      const [c, x, y] = f.map((i) => group[i]);
      if (p.times || x + y === c || (c > 0 && x > 0 && y > 0)) return false;
      const signs = [1, -1];
      return signs.some((i) =>
        signs.some((j) =>
          signs.some((k) => x * i + y * j === c * k && (i > 0 || x < 0) && (j > 0 || y < 0) && (k > 0 || c < 0)),
        ),
      );
    };
    const all = threes(group.length);
    const signs = all.find(blind);
    const added = p.times && all.find(([c, x, y]) => group[x] + group[y] === group[c]);
    const swapped: Fact = [a, made, b];
    const nothing = all.find((f) => {
      const [x, y, z] = f.map((i) => group[i]).sort((m, n) => m - n);
      return !blind(f) && x + y !== z && x * y !== z && [...f].sort().join() !== [...facts[0]].sort().join();
    });
    const sumsUp = p.times && group[made] + group[b] === group[a];
    return [
      instead(0, [made, a, a], "used-a-number-twice"),
      instead(4, [facts[4][0], facts[4][1], facts[4][1]], "used-a-number-twice"),
      ...(sumsUp ? [] : [instead(0, swapped, blind(swapped) ? "lost-a-negative-sign" : "chose-a-part-as-the-sum")]),
      ...(signs ? [instead(0, signs, "lost-a-negative-sign")] : []),
      ...(added ? [instead(0, added, "added-instead-of-multiplying")] : []),
      ...(nothing ? [instead(0, nothing, null)] : []),
    ];
  },

  misfit({ groups, times }, level) {
    const [from, to] = RULES[level];
    if (groups.length !== 4 || groups.some((g) => g.length !== 4)) return "the wrong size";
    if (!!times !== (level === 5)) return "hides the wrong thing";
    if (groups.flat().some((n) => !Number.isInteger(n) || n === 0 || n < from || n > to))
      return "a number out of range";
    if (groups.some((g) => new Set(g).size !== 4)) return "a number is there twice";
    const found = groups.map((g) => answers(g, !!times));
    if (found.some((f) => f.length !== 1)) return "a group without exactly one answer";
    const last = found.map(([[made]], g) => groups[g][made]);
    if (new Set(last).size !== 4 || answers(last, false).length !== 1) return "a last group without exactly one answer";
    const isMost = groups.map((g, i) => Math.max(...g) === last[i]);
    if (level === 1 && isMost.includes(false)) return "an answer that isn't the largest";
    if (level === 2 && isMost.includes(true)) return "an answer that's the largest";
    if (level === 3 && new Set(isMost).size === 1) return "answers whose size gives them away";
    // Without carrying, the ones of the answer are at least as large as the ones of each part.
    if (level === 3 && found.some(([[made, a]], g) => groups[g][made] % 10 >= groups[g][a] % 10))
      return "a sum without carrying";
    if (level === 4 && groups.some((g) => Math.min(...g) > 0)) return "a group with nothing below zero";
    if (level === 4 && found.filter(([[, a, b]], g) => groups[g][a] < 0 || groups[g][b] < 0).length < 2)
      return "hardly needs negative numbers";
    if (level === 5 && groups.every((g) => answers(g, false).length === 0)) return "adding never looks right";
    return null;
  },
});
