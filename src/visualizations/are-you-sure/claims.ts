/*
 * Level 1: claims about one number. Whether a claim is always, sometimes or never true is worked out from the numbers
 * offered, which always include one that works and one that doesn't whenever there are any. claims.test.ts checks that.
 */

export type Verdict = "always" | "sometimes" | "never";
export const VERDICTS: readonly Verdict[] = ["always", "sometimes", "never"];

export interface Claim {
  id: string;
  says: string;
  /** Which numbers it's about. */
  about: string;
  /** Numbers to try, smallest first. */
  pool: readonly number[];
  holds: (n: number) => boolean;
  /** What someone finds with this number. `ok` is what they decide, which may be a slip. */
  tells: (n: number, ok: boolean) => string;
  /** Why it's always or never true. If it's only sometimes true, a reason that sounds good and isn't. */
  because: string;
  /** Something true that doesn't explain it. */
  unfit: string;
}

/** A number with a real minus sign, and in parentheses inside a calculation. */
export const show = (n: number) => String(n).replace("-", "−");
const inside = (n: number) => (n < 0 ? `(${show(n)})` : show(n));
const not = (ok: boolean) => (ok ? "" : "not ");

const ANY = "any number: positive, negative, 0 or a decimal";
const WHOLE = "any whole number: 0, 1, 2, 3 and so on";
const any = [-10, -4, -3, -1, 0, 0.5, 1, 2, 3, 6, 10];
const whole = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15];
const odd = [1, 3, 5, 7, 9, 11, 13, 15, 21];

export const CLAIMS: readonly Claim[] = [
  // ---- sometimes ----
  {
    id: "double-bigger",
    says: "Doubling a number makes it bigger.",
    about: ANY,
    pool: any,
    holds: (n) => 2 * n > n,
    tells: (n, ok) => `Double ${show(n)} is ${show(2 * n)}, which is ${not(ok)}bigger than ${show(n)}.`,
    because: "Two of something is more than one of it.",
    unfit: "Doubling is the same as multiplying by 2.",
  },
  {
    id: "square-bigger",
    says: "Squaring a number makes it bigger.",
    about: ANY,
    pool: [-10, -4, -1, 0, 0.1, 0.5, 1, 2, 3, 6, 10],
    holds: (n) => n * n > n,
    tells: (n, ok) =>
      `${inside(n)} × ${inside(n)} = ${show(n === 0.1 ? 0.01 : n * n)}, which is ${not(ok)}bigger than ${show(n)}.`,
    because: "Multiplying makes numbers bigger.",
    unfit: "Squaring means multiplying a number by itself.",
  },
  {
    id: "half-smaller",
    says: "Halving a number makes it smaller.",
    about: ANY,
    pool: [-10, -8, -4, -2, 0, 0.5, 1, 2, 6, 10],
    holds: (n) => n / 2 < n,
    tells: (n, ok) => `Half of ${show(n)} is ${show(n / 2)}, which is ${not(ok)}smaller than ${show(n)}.`,
    because: "Half of something is less than all of it.",
    unfit: "Halving is the same as dividing by 2.",
  },
  {
    id: "opposite-negative",
    says: "The opposite of a number is negative.",
    about: ANY,
    pool: any,
    holds: (n) => -n < 0,
    tells: (n, ok) => `The opposite of ${show(n)} is ${show(n === 0 ? 0 : -n)}, which is ${not(ok)}negative.`,
    because: "Taking the opposite puts a minus sign in front.",
    unfit: "A number and its opposite are equally far from 0.",
  },
  {
    id: "take-five",
    says: "Taking 5 away from a number leaves a negative number.",
    about: ANY,
    pool: [-6, -2, 0, 1, 3, 4.5, 5, 6, 8, 12],
    holds: (n) => n - 5 < 0,
    tells: (n, ok) => `${show(n)} − 5 = ${show(n - 5)}, which is ${not(ok)}negative.`,
    because: "Taking away makes a number go down.",
    unfit: "Taking away 5 is the same as adding −5.",
  },
  {
    id: "three-odd",
    says: "A multiple of 3 is odd.",
    about: "any multiple of 3: 0, 3, 6, 9 and so on",
    pool: [0, 3, 6, 9, 12, 15, 18, 21, 24, 27, 30],
    holds: (n) => n % 2 === 1,
    tells: (n, ok) => `${n} is a multiple of 3, and it is ${not(ok)}odd.`,
    because: "3 is odd, so its multiples are odd too.",
    unfit: "Multiples of 3 are 3 apart.",
  },
  {
    id: "prime-odd",
    says: "A prime number is odd.",
    about: "any prime number: 2, 3, 5, 7, 11 and so on",
    // Only one of them is even, so it's always offered.
    pool: [2, 3, 5, 7, 11, 13, 17, 19, 23, 29],
    holds: (n) => n % 2 === 1,
    tells: (n, ok) => `${n} is prime, and it is ${not(ok)}odd.`,
    because: "An even number can be divided by 2, so it can't be prime.",
    unfit: "A prime number has exactly two factors.",
  },
  {
    id: "half-even",
    says: "Half of an even number is even.",
    about: "any even number: 0, 2, 4, 6 and so on",
    pool: [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20],
    holds: (n) => (n / 2) % 2 === 0,
    tells: (n, ok) => `Half of ${n} is ${n / 2}, which is ${not(ok)}even.`,
    because: "Splitting an even number keeps it even.",
    unfit: "An even number can be split into two equal parts.",
  },
  {
    id: "square-is-double",
    says: "The square of a number is the same as its double.",
    about: ANY,
    pool: [-2, -1, 0, 0.5, 1, 2, 3, 4, 5, 10],
    holds: (n) => n * n === 2 * n,
    tells: (n, ok) =>
      `${inside(n)} × ${inside(n)} = ${show(n * n)} and 2 × ${inside(n)} = ${show(2 * n)}, so they are ${not(ok)}the same.`,
    because: "Squaring uses a 2, and so does doubling.",
    unfit: "Doubling a number is the same as adding it to itself.",
  },
  {
    id: "divide-smaller",
    says: "Dividing 12 by a number gives less than 12.",
    about: "any number above 0, decimals too",
    pool: [0.1, 0.25, 0.5, 1, 2, 3, 4, 6, 12, 24],
    holds: (n) => 12 / n < 12,
    tells: (n, ok) => `12 ÷ ${n} = ${12 / n}, which is ${not(ok)}less than 12.`,
    because: "Dividing splits a number into smaller parts.",
    unfit: "Dividing undoes multiplying.",
  },
  // ---- always ----
  {
    id: "one-more",
    says: "Adding 1 to a number makes it bigger.",
    about: ANY,
    pool: any,
    holds: (n) => n + 1 > n,
    tells: (n, ok) => `${show(n)} + 1 = ${show(n + 1)}, which is ${not(ok)}bigger than ${show(n)}.`,
    because: "Wherever you start on the number line, adding 1 moves you to the right.",
    unfit: "You can add numbers in either order.",
  },
  {
    id: "neighbors-odd",
    says: "A whole number plus the next one is odd.",
    about: WHOLE,
    pool: whole,
    holds: (n) => (n + n + 1) % 2 === 1,
    tells: (n, ok) => `${n} + ${n + 1} = ${2 * n + 1}, which is ${not(ok)}odd.`,
    because: "The next number is 1 more, so the total is a number doubled, plus 1.",
    unfit: "Every whole number has a next one.",
  },
  {
    id: "neighbors-times",
    says: "A whole number times the next one is even.",
    about: WHOLE,
    pool: whole,
    holds: (n) => (n * (n + 1)) % 2 === 0,
    tells: (n, ok) => `${n} × ${n + 1} = ${n * (n + 1)}, which is ${not(ok)}even.`,
    because: "Even and odd numbers take turns, so one of the two is even, and that makes the answer even.",
    unfit: "You can multiply two numbers in either order.",
  },
  {
    id: "six-even",
    says: "A multiple of 6 is even.",
    about: "any multiple of 6: 0, 6, 12, 18 and so on",
    pool: [0, 6, 12, 18, 24, 30, 36, 42, 48, 60],
    holds: (n) => n % 2 === 0,
    tells: (n, ok) => `${n} is a multiple of 6, and it is ${not(ok)}even.`,
    because: "Every 6 is three pairs, so any number of 6s is all pairs.",
    unfit: "6 is a bigger number than 2.",
  },
  {
    id: "five-then-three",
    says: "Add 5 to a number, then take away 3. You end up with more than you started with.",
    about: ANY,
    pool: any,
    holds: (n) => n + 5 - 3 > n,
    tells: (n, ok) =>
      `${show(n)} + 5 = ${show(n + 5)}, and taking away 3 leaves ${show(n + 2)}. That is ${not(ok)}more than ${show(n)}.`,
    because: "Going up 5 and down 3 is always going up 2.",
    unfit: "Adding and taking away undo each other.",
  },
  {
    id: "opposites-cancel",
    says: "A number and its opposite add up to 0.",
    about: ANY,
    pool: any,
    holds: (n) => n + -n === 0,
    tells: (n, ok) => `${show(n)} plus its opposite, ${show(n === 0 ? 0 : -n)}, does ${ok ? "" : "not "}make 0.`,
    because:
      "They're the same distance from 0 on opposite sides, so one takes you there and the other brings you back.",
    unfit: "0 is neither positive nor negative.",
  },
  {
    id: "odd-and-one",
    says: "An odd number plus 1 is even.",
    about: "any odd number: 1, 3, 5, 7 and so on",
    pool: odd,
    holds: (n) => (n + 1) % 2 === 0,
    tells: (n, ok) => `${n} + 1 = ${n + 1}, which is ${not(ok)}even.`,
    because: "An odd number is pairs with one left over, and the extra 1 is its partner.",
    unfit: "1 is an odd number too.",
  },
  {
    id: "add-then-double",
    says: "Adding 1 to a number and then doubling gives 2 more than only doubling it.",
    about: ANY,
    pool: any,
    holds: (n) => 2 * (n + 1) === 2 * n + 2,
    tells: (n, ok) =>
      `${show(n)} + 1 = ${show(n + 1)}, and doubled that's ${show(2 * n + 2)}. Only doubling gives ${show(2 * n)}. The first is ${not(ok)}2 more.`,
    because: "The extra 1 gets doubled along with everything else.",
    unfit: "Doubling a number is the same as adding it to itself.",
  },
  // ---- never ----
  {
    id: "three-or-five",
    says: "Adding 3 to a number gives the same answer as adding 5.",
    about: ANY,
    pool: any,
    holds: (n) => n + 3 === n + 5,
    tells: (n, ok) =>
      `${show(n)} + 3 = ${show(n + 3)} and ${show(n)} + 5 = ${show(n + 5)}. They are ${not(ok)}the same.`,
    because: "Adding 5 always takes you 2 further than adding 3.",
    unfit: "3 and 5 are both odd.",
  },
  {
    id: "square-negative",
    says: "The square of a number is negative.",
    about: ANY,
    pool: [-10, -4, -3, -1, 0, 0.5, 1, 2, 3, 6, 10],
    holds: (n) => n * n < 0,
    tells: (n, ok) => `${inside(n)} × ${inside(n)} = ${show(n * n)}, which is ${not(ok)}negative.`,
    because: "Two numbers with the same sign multiply to a positive number, and 0 × 0 is 0.",
    unfit: "Squaring means multiplying a number by itself.",
  },
  {
    id: "double-odd",
    says: "Double a whole number is odd.",
    about: WHOLE,
    pool: whole,
    holds: (n) => (2 * n) % 2 === 1,
    tells: (n, ok) => `Double ${n} is ${2 * n}, which is ${not(ok)}odd.`,
    because: "Double a number splits into two equal parts, so every dot in one part has a partner in the other.",
    unfit: "Some whole numbers are odd, and some are even.",
  },
  {
    id: "tens-end-five",
    says: "A multiple of 10 ends in 5.",
    about: "any multiple of 10: 0, 10, 20, 30 and so on",
    pool: [0, 10, 20, 30, 50, 70, 100, 150, 250, 500],
    holds: (n) => n % 10 === 5,
    tells: (n, ok) => `${n} is a multiple of 10, and it does ${ok ? "" : "not "}end in 5.`,
    because: "Counting by tens adds nothing to the ones, so the last digit stays 0.",
    unfit: "10 is 2 × 5.",
  },
  {
    id: "half-odd-whole",
    says: "Half of an odd number is a whole number.",
    about: "any odd number: 1, 3, 5, 7 and so on",
    pool: odd,
    holds: (n) => Number.isInteger(n / 2),
    tells: (n, ok) => `Half of ${n} is ${n / 2}, which is ${not(ok)}a whole number.`,
    because: "Share an odd number into two equal parts, and one is always left over to cut in half.",
    unfit: "Odd numbers are 2 apart.",
  },
  {
    id: "one-past-three",
    says: "One more than a multiple of 3 is also a multiple of 3.",
    about: "any multiple of 3: 0, 3, 6, 9 and so on",
    pool: [0, 3, 6, 9, 12, 15, 18, 21, 27, 30],
    holds: (n) => (n + 1) % 3 === 0,
    tells: (n, ok) => `${n} + 1 = ${n + 1}, which is ${not(ok)}a multiple of 3.`,
    because: "Multiples of 3 are 3 apart, so going up 1 from one never reaches the next.",
    unfit: "3 is an odd number.",
  },
  {
    id: "times-zero",
    says: "Multiplying a number by 0 gives 1.",
    about: ANY,
    pool: any,
    holds: () => false, // 0 is never 1
    tells: (n, ok) => `${inside(n)} × 0 = 0, which is ${not(ok)}the same as 1.`,
    because: "No groups of anything is nothing, whatever the number is.",
    unfit: "Multiplying a number by 1 leaves it the same.",
  },
  {
    id: "distance-negative",
    says: "A number's distance from 0 is negative.",
    about: ANY,
    pool: any,
    holds: (n) => Math.abs(n) < 0,
    tells: (n, ok) => `${show(n)} is ${show(Math.abs(n))} away from 0, and ${show(Math.abs(n))} is ${not(ok)}negative.`,
    because: "A distance counts how far, and the least it can be is 0.",
    unfit: "Every number is somewhere on the number line.",
  },
];

export const claimOf = (id: string): Claim | undefined => CLAIMS.find((c) => c.id === id);

/** What these numbers show about a claim. */
export function verdictFrom({ holds }: Claim, numbers: readonly number[]): Verdict {
  if (numbers.every(holds)) return "always";
  return numbers.some(holds) ? "sometimes" : "never";
}
