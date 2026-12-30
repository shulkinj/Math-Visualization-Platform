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
    goal: "An odd number plus an odd number is even",
    sizes: both([3, 5, 7], [3, 5, 7]),
    shows: ([a, b]) => `${a} + ${b}`,
    steps: [
      { id: "first", says: "Put the first odd number in pairs. One dot is left over.", needs: [] },
      { id: "second", says: "Put the second odd number in pairs. One dot is left over here too.", needs: [] },
      {
        id: "push",
        says: "Push the two numbers together, keeping the pairs. Now there are two leftover dots.",
        needs: ["first", "second"],
      },
      { id: "join", says: "The two leftover dots make a pair of their own.", needs: ["push"] },
      { id: "end", says: "Every dot is in a pair now, so the total is even.", needs: ["join"] },
    ],
    flaws: [
      {
        id: "x-smallest",
        insteadOf: "first",
        kind: "unfit",
        says: "Put the first odd number in pairs. One dot is left over, because 1 is the smallest odd number.",
      },
      {
        id: "x-tried",
        insteadOf: "join",
        kind: "examples",
        says: "3 + 5 = 8 and 7 + 9 = 16 are both even, so the two leftover dots always make a pair.",
      },
      {
        id: "x-claim",
        insteadOf: "join",
        kind: "circular",
        says: "The two leftover dots must make a pair, because odd plus odd is always even.",
      },
      {
        id: "x-cancel",
        insteadOf: "join",
        kind: "untrue",
        says: "The two leftover dots cancel each other out, so they're gone.",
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
    goal: "An odd number plus an even number is odd",
    sizes: both([3, 5, 7], [4, 6, 8]),
    shows: ([a, b]) => `${a} + ${b}`,
    steps: [
      { id: "odd", says: "Put the odd number in pairs. One dot is left over.", needs: [] },
      { id: "even", says: "Put the even number in pairs. No dot is left over.", needs: [] },
      { id: "push", says: "Push the two numbers together, keeping the pairs.", needs: ["odd", "even"] },
      {
        id: "alone",
        says: "Every other dot already has a partner, so the leftover dot still has none.",
        needs: ["push"],
      },
      { id: "end", says: "Pairs and one dot left over: the total is odd.", needs: ["alone"] },
    ],
    flaws: [
      {
        id: "x-pairs",
        insteadOf: "even",
        kind: "untrue",
        says: "Put the even number in pairs. No dot is left over, because an even number always makes an even number of pairs.",
      },
      {
        id: "x-tried",
        insteadOf: "alone",
        kind: "examples",
        says: "5 + 4 = 9 and 3 + 8 = 11 are both odd, so there's always one dot left over.",
      },
      {
        id: "x-claim",
        insteadOf: "alone",
        kind: "circular",
        says: "One dot must be left over, because odd plus even is always odd.",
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
    goal: "Any whole number times an even number is even",
    sizes: both([2, 3, 4, 5], [4, 6, 8]),
    shows: ([a, b]) => `${a} × ${b}`,
    steps: [
      { id: "row", says: "Show the even number as a row of pairs. No dot is left over.", needs: [] },
      { id: "copy", says: "Copy that row as many times as you like, one under another.", needs: ["row"] },
      { id: "none", says: "Each copy is still all pairs, so no row has a dot left over.", needs: ["copy"] },
      { id: "end", says: "The whole rectangle is pairs, so the total is even.", needs: ["none"] },
    ],
    flaws: [
      {
        id: "x-fours",
        insteadOf: "row",
        kind: "untrue",
        says: "Show the even number as a row of pairs. No dot is left over, because every even number can be split into 4s.",
      },
      {
        id: "x-tried",
        insteadOf: "none",
        kind: "examples",
        says: "2 rows of 4 have no dot left over, and neither do 3 rows of 4. So it's the same for any number of rows.",
      },
      {
        id: "x-claim",
        insteadOf: "none",
        kind: "circular",
        says: "No row has a dot left over, because a number times an even number is always even.",
      },
      {
        id: "x-same",
        insteadOf: "none",
        kind: "unfit",
        says: "No row has a dot left over, because all the rows are the same length.",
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
    goal: "An odd number times an odd number is odd",
    sizes: both([3, 5], [3, 5, 7, 9]),
    shows: ([a, b]) => `${a} × ${b}`,
    steps: [
      { id: "row", says: "Show one odd number as a row of pairs. One dot is left over.", needs: [] },
      { id: "copy", says: "Copy that row, an odd number of times in all.", needs: ["row"] },
      {
        id: "column",
        says: "The leftover dots line up in a column. There's one for each row, so there's an odd number of them.",
        needs: ["copy"],
      },
      { id: "pair", says: "Pair up the dots in that column. One is still left over.", needs: ["column"] },
      { id: "end", says: "Everything else is in pairs, so the total is odd.", needs: ["pair"] },
    ],
    flaws: [
      {
        id: "x-each-pair",
        insteadOf: "column",
        kind: "untrue",
        says: "The leftover dots line up in a column. There's one for each pair, so there's an odd number of them.",
      },
      {
        id: "x-tried",
        insteadOf: "pair",
        kind: "examples",
        says: "A column of 3 has one dot left over after pairing, and so does a column of 5. So every column like this does.",
      },
      {
        id: "x-claim",
        insteadOf: "end",
        kind: "circular",
        says: "The total is odd, because an odd number times an odd number is always odd.",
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
    goal: "Three whole numbers in a row add up to 3 times the middle one",
    sizes: [2, 3, 4, 5, 6].map((m) => [m]),
    shows: ([m]) => `${m - 1} + ${m} + ${m + 1}`,
    steps: [
      {
        id: "show",
        says: "Show the three numbers as columns. Each is one dot taller than the one before.",
        needs: [],
      },
      { id: "move", says: "Move the top dot of the tallest column onto the shortest.", needs: ["show"] },
      { id: "match", says: "Now all three columns are as tall as the middle one.", needs: ["move"] },
      {
        id: "end",
        says: "No dots were added or lost, so the total is 3 times the middle number.",
        needs: ["match"],
      },
    ],
    flaws: [
      {
        id: "x-fewer",
        insteadOf: "move",
        kind: "untrue",
        says: "Move the top dot of the tallest column onto the shortest. That leaves one dot fewer in all.",
      },
      {
        id: "x-tried",
        insteadOf: "match",
        kind: "examples",
        says: "3, 4, 5 turns into 4, 4, 4, and 6, 7, 8 turns into 7, 7, 7. So the columns always end up as tall as the middle one.",
      },
      {
        id: "x-claim",
        insteadOf: "match",
        kind: "circular",
        says: "All three columns must be as tall as the middle one, because the total is always 3 times the middle number.",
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
    goal: "Adding odd numbers in turn, 1 + 3 + 5 and so on, always makes a square",
    sizes: [2, 3, 4].map((n) => [n]),
    shows: ([n]) =>
      grid(1, n + 1)
        .map((k) => 2 * k - 1)
        .join(" + "),
    steps: [
      { id: "one", says: "Start with 1 dot. It's a square, 1 across and 1 down.", needs: [] },
      {
        id: "bend",
        says: "To make any square one bigger, bend an L of dots around its corner.",
        needs: [],
      },
      {
        id: "two-more",
        says: "Each L has 2 more dots than the one before, one more at each end. So the Ls are 3, 5, 7 and so on.",
        needs: ["bend"],
      },
      {
        id: "next",
        says: "So adding the next odd number always turns a square into the next square.",
        needs: ["two-more"],
      },
      {
        id: "end",
        says: "Starting from 1 dot and adding odd numbers in turn, you always have a square.",
        needs: ["one", "next"],
      },
    ],
    flaws: [
      {
        id: "x-double",
        insteadOf: "two-more",
        kind: "untrue",
        says: "Each L has twice as many dots as the one before. So the Ls are 3, 5, 7 and so on.",
      },
      {
        id: "x-tried",
        insteadOf: "next",
        kind: "examples",
        says: "1 + 3 = 4 and 1 + 3 + 5 = 9 are squares, so adding the next odd number always makes the next square.",
      },
      {
        id: "x-claim",
        insteadOf: "next",
        kind: "circular",
        says: "The next odd number must turn a square into the next one, because adding odd numbers in turn always makes a square.",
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
    goal: "1 + 2 + 3 and so on, added up twice, is the last number times the next one",
    sizes: [2, 3, 4, 5, 6].map((n) => [n]),
    shows: ([n]) => grid(1, n).join(" + ") + ", twice",
    steps: [
      { id: "build", says: "Build stairs: a row of 1 dot, a row of 2, and so on up to the last number.", needs: [] },
      { id: "copy", says: "Make a second copy of the stairs, and turn it upside down.", needs: ["build"] },
      {
        id: "fit",
        says: "Fit the two together. One copy's rows grow by 1 as the other's shrink by 1, so every row is the same length.",
        needs: ["copy"],
      },
      {
        id: "length",
        says: "The first row is 1 dot and the last number together. So every row is one more than the last number.",
        needs: ["fit"],
      },
      {
        id: "end",
        says: "There are as many rows as the last number, so the total is the last number times the next one.",
        needs: ["length"],
      },
    ],
    flaws: [
      {
        id: "x-tried",
        insteadOf: "fit",
        kind: "examples",
        says: "Fit the two together. With 3 stairs the rows are all 4 long, and with 4 stairs they're all 5 long. So the rows always match.",
      },
      {
        id: "x-same",
        insteadOf: "fit",
        kind: "untrue",
        says: "Fit the two together. In each row, the two copies have the same number of dots, so every row is the same length.",
      },
      {
        id: "x-claim",
        insteadOf: "length",
        kind: "circular",
        says: "Every row must be one more than the last number, because the total is always the last number times the next one.",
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
