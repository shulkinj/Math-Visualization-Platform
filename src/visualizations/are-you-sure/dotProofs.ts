import { dot, line, type Bubble, type Dot, type Figure } from "../../core/patterns";
import type { Proof } from "../../core/proofs";
import type { FlawKind } from "./flaws";

/*
 * Level 2: proofs made of pictures. The words are true for every number, and the picture shows them for the numbers in
 * the problem. A filled dot is in a group, and a hollow one isn't yet.
 */

export interface Picture {
  figure: Figure;
  bubbles: Bubble[];
}

export interface DotProof extends Proof<FlawKind> {
  /** Steps a classmate can leave out, so that exactly one other step is missing what it needs. */
  gaps: readonly string[];
  /** The numbers its pictures can show. */
  sizes: readonly (readonly number[])[];
  /** What the pictures show: "5 + 3". */
  shows: (numbers: readonly number[]) => string;
  /** The picture for one of its own steps. */
  draw: (step: string, numbers: readonly number[]) => Picture;
}

const [MATH, NEW, OTHER] = ["k1", "k4", "k5"];
const group = (kind: string, dots: Dot[]): Bubble => ({ id: `${kind}-${dots[0].col}-${dots[0].row}`, kind, dots });
const picture = (bubbles: Bubble[], hollow: Dot[] = []): Picture => ({
  figure: [...bubbles.flatMap((b) => b.dots), ...hollow],
  bubbles,
});
const upTo = (n: number) => Array.from({ length: n }, (_, i) => i);

/** Pairs standing side by side, from a column on. */
const pairs = (count: number, col = 0) => upTo(count).map((i) => group(MATH, line(col + i, 0, 0, 1, 2)));
/** Pairs lying in a row. */
const rowPairs = (dots: number, row: number) =>
  upTo(Math.floor(dots / 2)).map((i) => group(MATH, line(2 * i, row, 1, 0, 2)));
const half = (n: number) => Math.floor(n / 2);

const grid = (from: number, to: number) => upTo(to - from + 1).map((i) => from + i);
const both = (a: readonly number[], b: readonly number[]) => a.flatMap((x) => b.map((y) => [x, y]));

/** An L around the corner of a square, which makes it `side` dots wide. */
const corner = (side: number) => [...line(side - 1, 0, 0, 1, side), ...line(0, side - 1, 1, 0, side - 1)];
const KINDS = ["k1", "k4", "k5", "k3", "k2"];

export const DOT_PROOFS: readonly DotProof[] = [
  {
    id: "odd-odd",
    gaps: ["join"],
    goal: "An odd number plus an odd number is always even",
    sizes: both([3, 5, 7], [3, 5, 7]),
    shows: ([a, b]) => `${a} + ${b}`,
    steps: [
      { id: "first", says: "Put the first number's dots in pairs. It's odd, so 1 dot is left over.", needs: [] },
      { id: "second", says: "Put the second number's dots in pairs. It's odd, so 1 dot is left over.", needs: [] },
      {
        id: "push",
        says: "Put the two numbers together. Now there are 2 leftover dots.",
        needs: ["first", "second"],
      },
      { id: "join", says: "Make the 2 leftover dots into a pair.", needs: ["push"] },
      { id: "end", says: "Now every dot is in a pair, so the total is even.", needs: ["join"] },
    ],
    flaws: [
      {
        id: "x-smallest",
        insteadOf: "first",
        kind: "unfit",
        says: "Put the first number's dots in pairs. 1 dot is left over, because 1 is the smallest odd number.",
      },
      {
        id: "x-tried",
        insteadOf: "join",
        kind: "examples",
        says: "3 + 5 = 8 and 7 + 9 = 16 are even. So the 2 leftover dots always make a pair.",
      },
      {
        id: "x-claim",
        insteadOf: "join",
        kind: "circular",
        says: "The 2 leftover dots make a pair, because odd + odd is always even.",
      },
      {
        id: "x-cancel",
        insteadOf: "join",
        kind: "untrue",
        says: "Take away the 2 leftover dots. The total stays the same.",
      },
    ],
    draw: (step, [a, b]) => {
      const [p, q] = [half(a), half(b)];
      const [over, under] = [dot(p, 0), dot(p, 1)];
      if (step === "first") return picture(pairs(p), [over]);
      if (step === "second") return picture(pairs(q, 1), [dot(0, 1)]);
      const all = [...pairs(p), ...pairs(q, p + 1)];
      if (step === "push") return picture(all, [over, under]);
      return picture([...all, group(step === "join" ? NEW : MATH, [over, under])]);
    },
  },
  {
    id: "odd-even",
    gaps: [],
    goal: "An odd number plus an even number is always odd",
    sizes: both([3, 5, 7], [4, 6, 8]),
    shows: ([a, b]) => `${a} + ${b}`,
    steps: [
      { id: "odd", says: "Put the odd number's dots in pairs. 1 dot is left over.", needs: [] },
      { id: "even", says: "Put the even number's dots in pairs. No dots are left over.", needs: [] },
      { id: "push", says: "Put the two numbers together. Keep all the pairs.", needs: ["odd", "even"] },
      {
        id: "alone",
        says: "There is only 1 leftover dot, so it has nothing to pair with.",
        needs: ["push"],
      },
      { id: "end", says: "The total is pairs and 1 leftover dot, so it's odd.", needs: ["alone"] },
    ],
    flaws: [
      {
        id: "x-pairs",
        insteadOf: "even",
        kind: "untrue",
        says: "Put the even number's dots in pairs. No dots are left over, because an even number always makes an even number of pairs.",
      },
      {
        id: "x-tried",
        insteadOf: "alone",
        kind: "examples",
        says: "5 + 4 = 9 and 3 + 8 = 11 are odd. So there is always 1 leftover dot.",
      },
      {
        id: "x-claim",
        insteadOf: "alone",
        kind: "circular",
        says: "There is 1 leftover dot, because odd + even is always odd.",
      },
    ],
    draw: (step, [a, b]) => {
      const [p, q] = [half(a), half(b)];
      if (step === "odd") return picture(pairs(p), [dot(p, 0)]);
      if (step === "even") return picture(pairs(q));
      const last = dot(p + q, 0);
      if (step === "alone") return picture([...pairs(p + q), group(NEW, [last])]);
      return picture(pairs(p + q), [last]);
    },
  },
  {
    id: "times-even",
    gaps: ["copy"],
    goal: "A whole number times an even number is always even",
    sizes: both([2, 3, 4, 5], [4, 6, 8]),
    shows: ([a, b]) => `${a} × ${b}`,
    steps: [
      {
        id: "row",
        says: "Make a row with the even number of dots. Put them in pairs, with none left over.",
        needs: [],
      },
      { id: "copy", says: "Copy the row until you have as many rows as the other number.", needs: ["row"] },
      { id: "none", says: "The copies are in pairs too, so no row has a leftover dot.", needs: ["copy"] },
      { id: "end", says: "So all the dots together are in pairs. The total is even.", needs: ["none"] },
    ],
    flaws: [
      {
        id: "x-fours",
        insteadOf: "row",
        kind: "untrue",
        says: "Make a row with the even number of dots. None are left over, because every even number splits into 4s.",
      },
      {
        id: "x-tried",
        insteadOf: "none",
        kind: "examples",
        says: "2 rows of 4 have no leftover dots, and 3 rows of 4 don't either. So no number of rows ever does.",
      },
      {
        id: "x-claim",
        insteadOf: "none",
        kind: "circular",
        says: "No row has a leftover dot, because a number times an even number is always even.",
      },
      {
        id: "x-same",
        insteadOf: "none",
        kind: "unfit",
        says: "No row has a leftover dot, because all the rows are the same length.",
      },
    ],
    draw: (step, [rows, length]) => {
      if (step === "row") return picture(rowPairs(length, 0));
      if (step === "copy") return picture(upTo(rows).map((r) => group(OTHER, line(0, r, 1, 0, length))));
      const all = upTo(rows).flatMap((r) => rowPairs(length, r));
      return picture(step === "none" ? all.map((b) => (b.dots[0].row % 2 ? { ...b, kind: OTHER } : b)) : all);
    },
  },
  {
    id: "odd-times-odd",
    gaps: ["column"],
    goal: "An odd number times an odd number is always odd",
    sizes: both([3, 5], [3, 5, 7, 9]),
    shows: ([a, b]) => `${a} × ${b}`,
    steps: [
      { id: "row", says: "Make a row with one of the numbers. Put its dots in pairs. 1 dot is left over.", needs: [] },
      { id: "copy", says: "Copy the row until you have as many rows as the other number.", needs: ["row"] },
      {
        id: "column",
        says: "Each row has 1 leftover dot, and there are an odd number of rows. So there are an odd number of leftover dots.",
        needs: ["copy"],
      },
      { id: "pair", says: "Put those leftover dots in pairs. 1 dot still has no partner.", needs: ["column"] },
      { id: "end", says: "Every dot except that 1 is in a pair, so the total is odd.", needs: ["pair"] },
    ],
    flaws: [
      {
        id: "x-each-pair",
        insteadOf: "column",
        kind: "untrue",
        says: "Each pair has 1 leftover dot, so there are an odd number of leftover dots.",
      },
      {
        id: "x-tried",
        insteadOf: "pair",
        kind: "examples",
        says: "With 3 leftover dots, 1 has no partner. With 5, 1 has no partner. So there is always 1 with no partner.",
      },
      {
        id: "x-claim",
        insteadOf: "end",
        kind: "circular",
        says: "The total is odd, because odd × odd is always odd.",
      },
    ],
    draw: (step, [rows, length]) => {
      if (step === "row") return picture(rowPairs(length, 0), [dot(length - 1, 0)]);
      const all = upTo(rows).flatMap((r) => rowPairs(length, r));
      const column = line(length - 1, 0, 0, 1, rows);
      if (step === "copy") return picture(all, column);
      if (step === "column") return picture([...all, group(NEW, column)]);
      const up = upTo(half(rows)).map((i) => group(step === "pair" ? NEW : MATH, line(length - 1, 2 * i, 0, 1, 2)));
      return picture([...all, ...up], [column.at(-1)!]);
    },
  },
  {
    id: "three-in-a-row",
    gaps: ["move"],
    goal: "Three whole numbers in a row, like 4 + 5 + 6, always add up to 3 times the middle one",
    sizes: [2, 3, 4, 5, 6].map((m) => [m]),
    shows: ([m]) => `${m - 1} + ${m} + ${m + 1}`,
    steps: [
      {
        id: "show",
        says: "Make a column of dots for each number. Each column is 1 dot taller than the one before.",
        needs: [],
      },
      { id: "move", says: "Move 1 dot from the tallest column to the shortest.", needs: ["show"] },
      { id: "match", says: "Now all three columns are as tall as the middle one.", needs: ["move"] },
      {
        id: "end",
        says: "Moving a dot doesn't change the total. So the total is 3 times the middle number.",
        needs: ["match"],
      },
    ],
    flaws: [
      {
        id: "x-fewer",
        insteadOf: "move",
        kind: "untrue",
        says: "Move 1 dot from the tallest column to the shortest. Now there is 1 dot fewer in all.",
      },
      {
        id: "x-tried",
        insteadOf: "match",
        kind: "examples",
        says: "3, 4, 5 becomes 4, 4, 4. And 6, 7, 8 becomes 7, 7, 7. So the columns always end up the same height.",
      },
      {
        id: "x-claim",
        insteadOf: "match",
        kind: "circular",
        says: "Now all three columns are as tall as the middle one, because the total is always 3 times the middle number.",
      },
    ],
    draw: (step, [m]) => {
      const column = (col: number, height: number, kind = MATH) =>
        height > 0 ? [group(kind, line(col, m + 1 - height, 0, 1, height))] : [];
      if (step === "show") return picture([-1, 0, 1].flatMap((d) => column(d + 1, m + d)));
      if (step === "move")
        return picture([...column(0, m - 1), group(NEW, [dot(0, 1)]), ...column(1, m), ...column(2, m)]);
      if (step === "match") return picture([0, 1, 2].flatMap((c) => column(c, m)));
      return picture(upTo(m).map((r) => group(OTHER, line(0, r, 1, 0, 3))));
    },
  },
  {
    id: "odd-squares",
    gaps: ["two-more"],
    goal: "Odd numbers added in order from 1, like 1 + 3 + 5, always make a square",
    sizes: [2, 3, 4].map((n) => [n]),
    shows: ([n]) =>
      grid(1, n + 1)
        .map((k) => 2 * k - 1)
        .join(" + "),
    steps: [
      { id: "one", says: "Start with 1 dot. That's a square, 1 dot wide.", needs: [] },
      {
        id: "bend",
        says: "To make any square 1 dot wider, add an L of dots around its corner.",
        needs: [],
      },
      {
        id: "two-more",
        says: "The first L has 3 dots, and each new L has 2 more than the last. So the Ls are the odd numbers 3, 5, 7 and so on.",
        needs: ["bend"],
      },
      {
        id: "next",
        says: "So adding the next odd number always turns a square into the next bigger square.",
        needs: ["two-more"],
      },
      {
        id: "end",
        says: "We start with a square, and each odd number we add makes a bigger square. So the total is always a square.",
        needs: ["one", "next"],
      },
    ],
    flaws: [
      {
        id: "x-double",
        insteadOf: "two-more",
        kind: "untrue",
        says: "The first L has 3 dots, and each new L has twice as many as the last. So the Ls are the odd numbers 3, 5, 7 and so on.",
      },
      {
        id: "x-tried",
        insteadOf: "next",
        kind: "examples",
        says: "1 + 3 = 4 and 1 + 3 + 5 = 9 are squares. So adding the next odd number always makes a bigger square.",
      },
      {
        id: "x-claim",
        insteadOf: "next",
        kind: "circular",
        says: "Adding the next odd number makes a bigger square, because odd numbers added in order from 1 always make a square.",
      },
    ],
    draw: (step, [n]) => {
      const square = (side: number, kind: string) =>
        group(
          kind,
          upTo(side).flatMap((r) => line(0, r, 1, 0, side)),
        );
      const nested = grid(1, n + 1).map((k) => group(KINDS[(k - 1) % KINDS.length], corner(k)));
      if (step === "one") return picture([square(1, MATH)]);
      if (step === "bend") return picture([square(n, MATH)], corner(n + 1));
      if (step === "two-more") return picture(nested);
      if (step === "next") return picture([square(n, MATH), group(NEW, corner(n + 1))]);
      return picture([square(n + 1, MATH)]);
    },
  },
  {
    id: "stairs",
    gaps: ["copy", "length"],
    goal: "Add 1 + 2 + 3 and so on. Twice the total is always the last number times the number after it",
    sizes: [2, 3, 4, 5, 6].map((n) => [n]),
    shows: ([n]) => grid(1, n).join(" + ") + ", twice",
    steps: [
      {
        id: "build",
        says: "Make stairs of dots: 1 in the first row, 2 in the next, and so on, up to the last number.",
        needs: [],
      },
      { id: "copy", says: "Make a second set of stairs, and turn it upside down.", needs: ["build"] },
      {
        id: "fit",
        says: "Fit the two sets together. In each new row, one set has 1 more dot and the other has 1 fewer. So all the rows are the same length.",
        needs: ["copy"],
      },
      {
        id: "length",
        says: "The first row is 1 dot from one set, and the last number of dots from the other. So every row has 1 more dot than the last number.",
        needs: ["fit"],
      },
      {
        id: "end",
        says: "There are as many rows as the last number. So both sets together make the last number times the number after it.",
        needs: ["length"],
      },
    ],
    flaws: [
      {
        id: "x-tried",
        insteadOf: "fit",
        kind: "examples",
        says: "Fit the two sets together. With 3 stairs, all the rows have 4 dots. With 4 stairs, they all have 5. So the rows are always the same length.",
      },
      {
        id: "x-same",
        insteadOf: "fit",
        kind: "untrue",
        says: "Fit the two sets together. In each row, both sets have the same number of dots. So all the rows are the same length.",
      },
      {
        id: "x-claim",
        insteadOf: "length",
        kind: "circular",
        says: "Every row has 1 more dot than the last number, because twice the total is always the last number times the number after it.",
      },
    ],
    draw: (step, [n]) => {
      const stairs = (kind: string) => upTo(n).map((r) => group(kind, line(0, r, 1, 0, r + 1)));
      const turned = (gap: number) => upTo(n).map((r) => group(OTHER, line(r + 1 + gap, r, 1, 0, n - r)));
      if (step === "build") return picture(stairs(MATH));
      if (step === "copy") return picture([...stairs(MATH), ...turned(1)]);
      if (step === "fit") return picture([...stairs(MATH), ...turned(0)]);
      if (step === "length")
        return picture([...stairs(MATH), ...turned(0)].map((b) => (b.dots[0].row ? b : { ...b, kind: NEW })));
      return picture(upTo(n).map((r) => group(MATH, line(0, r, 1, 0, n + 1))));
    },
  },
];

export const dotProofOf = (id: string): DotProof | undefined => DOT_PROOFS.find((p) => p.id === id);
