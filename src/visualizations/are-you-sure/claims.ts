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
const WHOLE = "a whole number: 0, 1, 2, 3 and so on";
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
    because: "Half of something is less than the whole thing.",
    unfit: "Halving is the same as dividing by 2.",
  },
  {
    id: "opposite-negative",
    says: "The opposite of a number is negative.",
    about: ANY,
    pool: any,
    holds: (n) => -n < 0,
    tells: (n, ok) => `The opposite of ${show(n)} is ${show(n === 0 ? 0 : -n)}, which is ${not(ok)}negative.`,
    because: "To write the opposite, you put a minus sign in front.",
    unfit: "A number and its opposite are equally far from 0.",
  },
  {
    id: "take-five",
    says: "Subtracting 5 from a number gives a negative number.",
    about: ANY,
    pool: [-6, -2, 0, 1, 3, 4.5, 5, 6, 8, 12],
    holds: (n) => n - 5 < 0,
    tells: (n, ok) => `${show(n)} − 5 = ${show(n - 5)}, which is ${not(ok)}negative.`,
    because: "Subtracting makes a number go down.",
    unfit: "Subtracting 5 is the same as adding −5.",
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
    says: "Squaring a number gives the same answer as doubling it.",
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
    because: "Adding 1 always moves you to the right on the number line, to a bigger number.",
    unfit: "You can add numbers in either order.",
  },
  {
    id: "neighbors-odd",
    says: "A whole number plus the next whole number is odd.",
    about: WHOLE,
    pool: whole,
    holds: (n) => (n + n + 1) % 2 === 1,
    tells: (n, ok) => `${n} + ${n + 1} = ${2 * n + 1}, which is ${not(ok)}odd.`,
    because: "The next number is 1 more. So the total is double the number, plus 1, and that's odd.",
    unfit: "Every whole number has a next one.",
  },
  {
    id: "neighbors-times",
    says: "A whole number times the next whole number is even.",
    about: WHOLE,
    pool: whole,
    holds: (n) => (n * (n + 1)) % 2 === 0,
    tells: (n, ok) => `${n} × ${n + 1} = ${n * (n + 1)}, which is ${not(ok)}even.`,
    because: "One of the two numbers is always even, and an even number times a whole number is even.",
    unfit: "You can multiply two numbers in either order.",
  },
  {
    id: "six-even",
    says: "A multiple of 6 is even.",
    about: "any multiple of 6: 0, 6, 12, 18 and so on",
    pool: [0, 6, 12, 18, 24, 30, 36, 42, 48, 60],
    holds: (n) => n % 2 === 0,
    tells: (n, ok) => `${n} is a multiple of 6, and it is ${not(ok)}even.`,
    because: "6 is three pairs, so any number of 6s can be put in pairs.",
    unfit: "6 is a bigger number than 2.",
  },
  {
    id: "five-then-three",
    says: "Add 5 to a number, then subtract 3. You get more than you started with.",
    about: ANY,
    pool: any,
    holds: (n) => n + 5 - 3 > n,
    tells: (n, ok) =>
      `${show(n)} + 5 = ${show(n + 5)}, and ${show(n + 5)} − 3 = ${show(n + 2)}. That is ${not(ok)}more than ${show(n)}.`,
    because: "Going up 5 and then down 3 always takes you up 2.",
    unfit: "Adding and subtracting undo each other.",
  },
  {
    id: "opposites-cancel",
    says: "A number and its opposite add up to 0.",
    about: ANY,
    pool: any,
    holds: (n) => n + -n === 0,
    tells: (n, ok) => `${show(n)} plus its opposite, ${show(n === 0 ? 0 : -n)}, does ${ok ? "" : "not "}make 0.`,
    because: "They are the same distance from 0 in opposite directions, so they cancel out.",
    unfit: "0 is neither positive nor negative.",
  },
  {
    id: "odd-and-one",
    says: "An odd number plus 1 is even.",
    about: "any odd number: 1, 3, 5, 7 and so on",
    pool: odd,
    holds: (n) => (n + 1) % 2 === 0,
    tells: (n, ok) => `${n} + 1 = ${n + 1}, which is ${not(ok)}even.`,
    because: "An odd number is pairs with 1 left over. The 1 you add makes a pair with it.",
    unfit: "1 is an odd number too.",
  },
  {
    id: "add-then-double",
    says: "Add 1 to a number, then double it. You get 2 more than if you only double the number.",
    about: ANY,
    pool: any,
    holds: (n) => 2 * (n + 1) === 2 * n + 2,
    tells: (n, ok) =>
      `${show(n)} + 1 = ${show(n + 1)}, and double that is ${show(2 * n + 2)}. Double ${show(n)} is ${show(2 * n)}. The first answer is ${not(ok)}2 more.`,
    because: "The 1 you add gets doubled too, and that makes the extra 2.",
    unfit: "Doubling a number is the same as adding it to itself.",
  },
  // ---- never ----
  {
    id: "three-or-five",
    says: "Adding 3 to a number gives the same answer as adding 5 to it.",
    about: ANY,
    pool: any,
    holds: (n) => n + 3 === n + 5,
    tells: (n, ok) =>
      `${show(n)} + 3 = ${show(n + 3)} and ${show(n)} + 5 = ${show(n + 5)}. They are ${not(ok)}the same.`,
    because: "Adding 5 always gives 2 more than adding 3.",
    unfit: "3 and 5 are both odd.",
  },
  {
    id: "square-negative",
    says: "The square of a number is negative.",
    about: ANY,
    pool: [-10, -4, -3, -1, 0, 0.5, 1, 2, 3, 6, 10],
    holds: (n) => n * n < 0,
    tells: (n, ok) => `${inside(n)} × ${inside(n)} = ${show(n * n)}, which is ${not(ok)}negative.`,
    because: "Positive × positive is positive, negative × negative is positive, and 0 × 0 is 0.",
    unfit: "Squaring means multiplying a number by itself.",
  },
  {
    id: "double-odd",
    says: "Doubling a whole number gives an odd number.",
    about: WHOLE,
    pool: whole,
    holds: (n) => (2 * n) % 2 === 1,
    tells: (n, ok) => `Double ${n} is ${2 * n}, which is ${not(ok)}odd.`,
    because: "Doubling makes two equal groups. Pair them up, one from each group, and none are left over.",
    unfit: "Some whole numbers are odd, and some are even.",
  },
  {
    id: "tens-end-five",
    says: "A multiple of 10 ends in 5.",
    about: "any multiple of 10: 0, 10, 20, 30 and so on",
    pool: [0, 10, 20, 30, 50, 70, 100, 150, 250, 500],
    holds: (n) => n % 10 === 5,
    tells: (n, ok) => `${n} is a multiple of 10, and it does ${ok ? "" : "not "}end in 5.`,
    because: "A multiple of 10 is made of whole tens, so its last digit is always 0.",
    unfit: "10 is 2 × 5.",
  },
  {
    id: "half-odd-whole",
    says: "Half of an odd number is a whole number.",
    about: "any odd number: 1, 3, 5, 7 and so on",
    pool: odd,
    holds: (n) => Number.isInteger(n / 2),
    tells: (n, ok) => `Half of ${n} is ${n / 2}, which is ${not(ok)}a whole number.`,
    because: "When you split an odd number into two equal groups, 1 is always left over.",
    unfit: "Odd numbers are 2 apart.",
  },
  {
    id: "one-past-three",
    says: "Add 1 to a multiple of 3, and you get another multiple of 3.",
    about: "any multiple of 3: 0, 3, 6, 9 and so on",
    pool: [0, 3, 6, 9, 12, 15, 18, 21, 27, 30],
    holds: (n) => (n + 1) % 3 === 0,
    tells: (n, ok) => `${n} + 1 = ${n + 1}, which is ${not(ok)}a multiple of 3.`,
    because: "The next multiple of 3 is 3 more, so adding 1 never reaches it.",
    unfit: "3 is an odd number.",
  },
  {
    id: "times-zero",
    says: "Multiplying a number by 0 gives 1.",
    about: ANY,
    pool: any,
    holds: () => false, // 0 is never 1
    tells: (n, ok) => `${inside(n)} × 0 = 0, which is ${not(ok)}the same as 1.`,
    because: "Zero groups of any number make 0, not 1.",
    unfit: "Multiplying a number by 1 leaves it the same.",
  },
  {
    id: "distance-negative",
    says: "A number's distance from 0 is negative.",
    about: ANY,
    pool: any,
    holds: (n) => Math.abs(n) < 0,
    tells: (n, ok) => `${show(n)} is ${show(Math.abs(n))} away from 0, and ${show(Math.abs(n))} is ${not(ok)}negative.`,
    because: "Distance tells how far away something is, and the smallest it can be is 0.",
    unfit: "Every number is somewhere on the number line.",
  },
];

export const claimOf = (id: string): Claim | undefined => CLAIMS.find((c) => c.id === id);

/** What these numbers show about a claim. */
export function verdictFrom({ holds }: Pick<Claim, "holds">, numbers: readonly number[]): Verdict {
  if (numbers.every(holds)) return "always";
  return numbers.some(holds) ? "sometimes" : "never";
}
