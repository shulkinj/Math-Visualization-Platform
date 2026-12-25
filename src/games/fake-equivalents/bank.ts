/**
 * The prompts. To add one, write an expression, an equal answer in a different form, and the classic wrong
 * answers. The tests check that every answer is equal and every mistake isn't. See docs/games/fake-equivalents.md.
 */
export const CATEGORIES = ["distribute", "negatives", "like-terms", "exponents", "factor", "squares"] as const;
export type Category = (typeof CATEGORIES)[number];

export interface Mistake {
  expr: string;
  /** A few words, shown on the ribbon at the reveal. */
  label: string;
  /** One sentence on what went wrong. */
  why: string;
}

export interface Prompt {
  id: string;
  expression: string;
  answer: string;
  tier: 1 | 2 | 3;
  category: Category;
  mistakes: Mistake[];
  /** The letter it uses, if not x. */
  variable?: string;
}

/** Shown while writing if the teacher turns hints on. It says where to look, never what to write. */
export const HINTS: Record<Category, string> = {
  distribute: "What do people forget when they multiply a whole parenthesis?",
  negatives: "Where could a minus sign go missing, or show up twice?",
  "like-terms": "Which terms might someone combine that shouldn't be combined?",
  exponents: "What might someone think a power does?",
  factor: "What could go wrong when you pull a number out in front?",
  squares: "What might someone leave out when they square a sum?",
};

const m = (expr: string, label: string, why: string): Mistake => ({ expr, label, why });

const SECOND = "Forgot to multiply the second term";
const secondWhy = "The number in front multiplies every term inside the parentheses, not just the first.";
const NEGNEG = "A negative times a negative is positive";
const WHOLE = "The minus applies to the whole parenthesis";
const wholeWhy = "Subtracting a parenthesis flips the sign of every term inside it.";
const MIDDLE = "The middle term goes missing";
const DOUBLED = "Doubled instead of squared";
const doubledWhy = "Squaring means multiplying something by itself, not by 2.";
const POWER = "Added powers of x that aren't alike";
const powerWhy = "Adding like terms counts how many there are. The power stays the same.";
const UNLIKE = "Combined unlike terms";
const unlikeWhy = "x terms and plain numbers count different things, so they can't be added into one term.";
const INSIDE = "Didn't divide the second term";
const insideWhy = "When you factor out a number, every term inside gets divided by it.";
const COEF = "The power skipped the number";
const coefWhy = "The power is outside the parentheses, so it applies to the number too.";
const TIMES = "Multiplied by the power";
const timesWhy = "A power says how many times to multiply something by itself. It isn't a number to multiply by.";
const SIGN = "Sign error";

export const BANK: Prompt[] = [
  // ---------- distribute ----------
  {
    id: "dist-3-x-minus-2",
    expression: "3(x - 2)",
    answer: "3x - 6",
    tier: 1,
    category: "distribute",
    mistakes: [
      m("3x - 2", SECOND, secondWhy),
      m("3x + 6", SIGN, "3 times −2 is −6, so the 6 is subtracted."),
      m("x - 6", "Forgot to multiply the first term", secondWhy),
    ],
  },
  {
    id: "dist-5-x-plus-4",
    expression: "5(x + 4)",
    answer: "5x + 20",
    tier: 1,
    category: "distribute",
    mistakes: [
      m("5x + 4", SECOND, secondWhy),
      m("5x + 9", "Added instead of multiplying", "5 times 4 is 20. Adding them gives 9."),
      m("25x", UNLIKE, unlikeWhy),
    ],
  },
  {
    id: "dist-2-3x-plus-1",
    expression: "2(3x + 1)",
    answer: "6x + 2",
    tier: 1,
    category: "distribute",
    mistakes: [
      m("6x + 1", SECOND, secondWhy),
      m("5x + 2", "Added instead of multiplying", "2 times 3x is 6x. Adding the 2 and the 3 gives 5x."),
      m("8x", UNLIKE, unlikeWhy),
    ],
  },
  {
    id: "dist-4-2x-minus-3",
    expression: "4(2x - 3)",
    answer: "8x - 12",
    tier: 1,
    category: "distribute",
    mistakes: [
      m("8x - 3", SECOND, secondWhy),
      m("6x - 12", "Added instead of multiplying", "4 times 2x is 8x. Adding the 4 and the 2 gives 6x."),
      m("8x + 12", SIGN, "4 times −3 is −12."),
    ],
  },
  {
    id: "dist-x-x-plus-2",
    expression: "x(x + 2)",
    answer: "x^2 + 2x",
    tier: 2,
    category: "distribute",
    mistakes: [
      m("x^2 + 2", SECOND, secondWhy),
      m("2x + 2", "x times x isn't 2x", "x + x is 2x, but x times x is x²."),
      m("3x^2", UNLIKE, "x² and 2x are different kinds of term, so they can't be added into one."),
    ],
  },
  {
    id: "dist-2-sums",
    expression: "2(x + 3) + 4",
    answer: "2x + 10",
    tier: 2,
    category: "distribute",
    mistakes: [
      m("2x + 7", SECOND, secondWhy),
      m("2x + 14", "Multiplied the 4 as well", "The 4 is outside the parentheses, so the 2 doesn't touch it."),
      m("12x", UNLIKE, unlikeWhy),
    ],
  },
  {
    id: "dist-half",
    expression: "1/2(4x + 6)",
    answer: "2x + 3",
    tier: 2,
    category: "distribute",
    mistakes: [
      m("2x + 6", SECOND, "Half of the whole parenthesis means half of every term."),
      m("8x + 12", "Doubled instead of halving", "Multiplying by 1/2 cuts each term in half."),
      m("5x", UNLIKE, unlikeWhy),
    ],
  },
  {
    id: "dist-two-parens",
    expression: "3(x + 1) + 2(x - 4)",
    answer: "5x - 5",
    tier: 3,
    category: "distribute",
    mistakes: [
      m("5x - 3", "Forgot to multiply the second terms", secondWhy),
      m("5x + 11", SIGN, "2 times −4 is −8, so 3 and −8 make −5."),
      m("6x - 5", "Multiplied the x terms", "3x + 2x is 5x. Multiplying the 3 and the 2 gives 6."),
    ],
  },
  // ---------- negatives ----------
  {
    id: "neg-2-x-minus-5",
    expression: "-2(x - 5)",
    answer: "-2x + 10",
    tier: 1,
    category: "negatives",
    mistakes: [
      m("-2x - 10", NEGNEG, "−2 times −5 is +10."),
      m("-2x + 5", SECOND, secondWhy),
      m("2x - 10", "Lost the minus in front", "The number in front is −2, so both products use −2."),
    ],
  },
  {
    id: "neg-minus-paren",
    expression: "4x - (x - 3)",
    answer: "3x + 3",
    tier: 2,
    category: "negatives",
    mistakes: [
      m("3x - 3", WHOLE, wholeWhy),
      m("5x + 3", "Added the x instead of subtracting", "4x take away x leaves 3x."),
      m("5x - 3", "Ignored the minus", wholeWhy),
    ],
  },
  {
    id: "neg-opposite",
    expression: "-(x + 7)",
    answer: "-x - 7",
    tier: 1,
    category: "negatives",
    mistakes: [
      m("-x + 7", WHOLE, wholeWhy),
      m("x - 7", "Flipped only the second sign", wholeWhy),
      m("-7x", UNLIKE, unlikeWhy),
    ],
  },
  {
    id: "neg-3-x-plus-2",
    expression: "-3(x + 2)",
    answer: "-3x - 6",
    tier: 1,
    category: "negatives",
    mistakes: [
      m("-3x + 6", "Lost a minus on the second term", "−3 times 2 is −6."),
      m("-3x + 2", SECOND, secondWhy),
      m("3x - 6", "Lost the minus on the first term", "−3 times x is −3x."),
    ],
  },
  {
    id: "neg-10-minus",
    expression: "10 - 2(x + 3)",
    answer: "4 - 2x",
    tier: 3,
    category: "negatives",
    mistakes: [
      m(
        "8x + 24",
        "Subtracted before multiplying",
        "The 2 is multiplying the parenthesis, so that comes before 10 − 2.",
      ),
      m("16 - 2x", WHOLE, "−2 times 3 is −6, so it's 10 − 6."),
      m("13 - 2x", SECOND, "−2 times 3 is −6. The 3 can't just be added on."),
    ],
  },
  {
    id: "neg-6-minus-paren",
    expression: "6 - (2 - x)",
    answer: "x + 4",
    tier: 2,
    category: "negatives",
    mistakes: [
      m("4 - x", WHOLE, wholeWhy),
      m("8 - x", "Added instead of subtracting", "6 take away 2 is 4."),
      m("x + 8", SIGN, "Subtracting the 2 leaves 4, not 8."),
    ],
  },
  {
    id: "neg-double",
    expression: "-(-4x + 1)",
    answer: "4x - 1",
    tier: 2,
    category: "negatives",
    mistakes: [
      m("4x + 1", WHOLE, wholeWhy),
      m("-4x - 1", NEGNEG, "The opposite of −4x is 4x."),
      m("-4x + 1", "Ignored the minus", wholeWhy),
    ],
  },
  {
    id: "neg-two-parens",
    expression: "2(x + 1) - 3(x - 2)",
    answer: "-x + 8",
    tier: 3,
    category: "negatives",
    mistakes: [
      m("-x - 4", WHOLE, "−3 times −2 is +6, so the numbers are 2 + 6."),
      m("-x + 3", SECOND, secondWhy),
      m("5x - 4", "Ignored the minus", "3(x − 2) is being taken away, not added."),
    ],
  },
  // ---------- like terms ----------
  {
    id: "like-5x-3x",
    expression: "5x + 2 + 3x - 7",
    answer: "8x - 5",
    tier: 1,
    category: "like-terms",
    mistakes: [
      m("8x + 5", SIGN, "2 − 7 is −5."),
      m("8x^2 - 5", POWER, powerWhy),
      m("15x", "Multiplied instead of adding", "5x + 3x is 8x, and the plain numbers don't disappear."),
    ],
  },
  {
    id: "like-x-plus-x",
    expression: "x + x + x + x",
    answer: "4x",
    tier: 1,
    category: "like-terms",
    mistakes: [
      m("x^4", "Mixed up adding and multiplying", "Four x's added make 4x. Four x's multiplied make x⁴."),
      m("4 + x", "Counted the x's separately", "There are 4 of them, so it's 4 times x."),
      m("4x^4", "Counted twice", "Adding them changes how many there are, not the power."),
    ],
  },
  {
    id: "like-7x-minus-x",
    expression: "7x - x",
    answer: "6x",
    tier: 1,
    category: "like-terms",
    mistakes: [
      m("7", "Took away the letter", "x means 1x, so 7x − 1x leaves 6x."),
      m("7x", "Forgot that x is 1x", "x means 1x, so taking it away changes the 7."),
      m("6", "Lost the x", "7 of something take away 1 of it is 6 of it, so the x stays."),
    ],
  },
  {
    id: "like-3x-plus-4",
    expression: "3x + 4 + 2x",
    answer: "5x + 4",
    tier: 1,
    category: "like-terms",
    mistakes: [
      m("9x", UNLIKE, unlikeWhy),
      m("5x^2 + 4", POWER, powerWhy),
      m("6x + 4", "Multiplied instead of adding", "3x + 2x is 5x."),
    ],
  },
  {
    id: "like-squares",
    expression: "2x^2 + 3x + x^2",
    answer: "3x^2 + 3x",
    tier: 2,
    category: "like-terms",
    mistakes: [
      m("6x^3", UNLIKE, "x² terms and x terms are different sizes, so they can't be added into one."),
      m("2x^4 + 3x", POWER, powerWhy),
      m("2x^2 + 3x", "Forgot that x² is 1x²", "2x² and one more x² make 3x²."),
    ],
  },
  {
    id: "like-negatives",
    expression: "4 - 6x - 9 + 2x",
    answer: "-4x - 5",
    tier: 2,
    category: "like-terms",
    mistakes: [
      m("-8x - 5", "Took the wrong sign with the term", "The 2x has a plus in front of it: −6 + 2 is −4."),
      m("4x - 5", SIGN, "−6 + 2 is −4."),
      m("-4x + 13", "Added the 9", "The 9 has a minus in front of it: 4 − 9 is −5."),
    ],
  },
  {
    id: "like-halves",
    expression: "1/2x + 1/2x + 3",
    answer: "x + 3",
    tier: 2,
    category: "like-terms",
    mistakes: [
      m("1/4x + 3", "Multiplied the fractions", "Two halves added make a whole."),
      m("1/2x + 3", "Counted one half only", "One half of x plus another half of x is all of x."),
      m("4x", UNLIKE, unlikeWhy),
    ],
  },
  // ---------- exponents ----------
  {
    id: "exp-2x-cubed",
    expression: "(2x)^3",
    answer: "8x^3",
    tier: 2,
    category: "exponents",
    mistakes: [
      m("2x^3", COEF, coefWhy),
      m("6x^3", "Multiplied the number by the power", timesWhy),
      m("8x", "The power skipped the x", "The power applies to the x as well as the 2."),
    ],
  },
  {
    id: "exp-x-x-x",
    expression: "x*x*x",
    answer: "x^3",
    tier: 1,
    category: "exponents",
    mistakes: [
      m("3x", "Added instead of multiplying", "x + x + x is 3x. Multiplying them gives x³."),
      m("x^2", "Lost count", "There are three x's multiplied together."),
      m("3x^3", "Counted twice", "The 3 is already there as the power."),
    ],
  },
  {
    id: "exp-3x-squared",
    expression: "(3x)^2",
    answer: "9x^2",
    tier: 1,
    category: "exponents",
    mistakes: [
      m("3x^2", COEF, coefWhy),
      m("6x^2", TIMES, timesWhy),
      m("9x", "The power skipped the x", "The power applies to the x as well as the 3."),
    ],
  },
  {
    id: "exp-x2-x2",
    expression: "x^2 * x^2",
    answer: "x^4",
    tier: 2,
    category: "exponents",
    mistakes: [
      m("2x^2", "Added instead of multiplying", "x² + x² is 2x². Multiplying them gives four x's multiplied."),
      m("2x^4", "Counted twice", "Each x² already has everything in it, so there's no extra 2."),
      m("x^3", "Lost count", "x · x · x · x is four x's multiplied together."),
    ],
  },
  {
    id: "exp-2x-3x",
    expression: "2x * 3x",
    answer: "6x^2",
    tier: 2,
    category: "exponents",
    mistakes: [
      m("6x", "Lost an x", "There's an x in each part, so x · x gives x²."),
      m("5x^2", "Added the numbers", "2 times 3 is 6."),
      m("5x", "Added instead of multiplying", "2x + 3x is 5x, but these are being multiplied."),
    ],
  },
  {
    id: "exp-x2-plus-x2",
    expression: "x^2 + x^2",
    answer: "2x^2",
    tier: 1,
    category: "exponents",
    mistakes: [
      m("x^4", "Mixed up adding and multiplying", "Two x² added make 2x². Two x² multiplied make x⁴."),
      m("2x^4", POWER, powerWhy),
      m("4x", "Turned the power into a number", "x² means x · x, not 2x."),
    ],
  },
  {
    id: "exp-neg-3-squared",
    expression: "(-2x)^2",
    answer: "4x^2",
    tier: 3,
    category: "exponents",
    mistakes: [m("-4x^2", NEGNEG, "−2x times −2x is positive."), m("-2x^2", COEF, coefWhy), m("-4x", TIMES, timesWhy)],
  },
  // ---------- factor ----------
  {
    id: "fac-6x-9",
    expression: "6x + 9",
    answer: "3(2x + 3)",
    tier: 2,
    category: "factor",
    mistakes: [
      m("3(2x + 9)", INSIDE, insideWhy),
      m("3(x + 3)", "Took out too much from the 6x", "3 times x is only 3x. It takes 2x to get back to 6x."),
      m("6(x + 3)", "Took out a number that doesn't divide both", "6 times 3 is 18, not 9."),
    ],
  },
  {
    id: "fac-4x-8",
    expression: "4x - 8",
    answer: "4(x - 2)",
    tier: 1,
    category: "factor",
    mistakes: [
      m("4(x - 8)", INSIDE, insideWhy),
      m("4(x + 2)", SIGN, "4 times 2 is +8, but we need −8."),
      m("-4x", UNLIKE, unlikeWhy),
    ],
  },
  {
    id: "fac-10x-5",
    expression: "10x + 5",
    answer: "5(2x + 1)",
    tier: 2,
    category: "factor",
    mistakes: [
      m("5(2x)", "Left nothing behind", "5 divided by 5 is 1, so a 1 has to stay in the parentheses."),
      m("5(2x + 5)", INSIDE, insideWhy),
      m("5(5x + 1)", "Subtracted instead of dividing", "10x divided by 5 is 2x."),
    ],
  },
  {
    id: "fac-x2-3x",
    expression: "x^2 + 3x",
    answer: "x(x + 3)",
    tier: 2,
    category: "factor",
    mistakes: [
      m("x(x + 3x)", INSIDE, "3x divided by x is 3."),
      m("x(3x + 1)", "Swapped the leftovers", "x² divided by x is x, and 3x divided by x is 3."),
      m("3x(x + 1)", "Took out a 3 that isn't in both", "3x times x is 3x², not x²."),
    ],
  },
  {
    id: "fac-neg-2x-6",
    expression: "-2x + 6",
    answer: "-2(x - 3)",
    tier: 3,
    category: "factor",
    mistakes: [
      m("-2(x + 3)", "Forgot to flip the sign", "−2 times 3 is −6. It takes −3 to get +6."),
      m("2(x + 3)", "Lost the minus", "2 times x is 2x, not −2x."),
      m("-2(x - 6)", INSIDE, insideWhy),
    ],
  },
  {
    id: "fac-trinomial",
    expression: "x^2 + 5x + 6",
    answer: "(x + 2)(x + 3)",
    tier: 3,
    category: "factor",
    mistakes: [
      m("(x + 1)(x + 6)", "Right product, wrong sum", "1 times 6 is 6, but 1 + 6 is 7 and we need 5x."),
      m("(x + 5)(x + 1)", "Used the 5 and the 1", "The two numbers multiply to 6 and add to 5."),
      m("(x - 2)(x - 3)", SIGN, "−2 and −3 add to −5, which gives −5x."),
    ],
  },
  {
    id: "fac-difference",
    expression: "x^2 - 9",
    answer: "(x + 3)(x - 3)",
    tier: 3,
    category: "factor",
    mistakes: [
      m("(x - 3)^2", "Squared a difference", "(x − 3)² also has a middle term, −6x."),
      m("(x - 9)(x + 1)", "Right product, wrong sum", "−9 and 1 multiply to −9, but they leave −8x in the middle."),
      m("(x + 9)(x - 9)", "Forgot the square root", "9 times 9 is 81. It takes 3 times 3 to get 9."),
    ],
  },
  // ---------- squares ----------
  {
    id: "sq-x-plus-3",
    expression: "(x + 3)^2",
    answer: "x^2 + 6x + 9",
    tier: 2,
    category: "squares",
    mistakes: [
      m("x^2 + 9", MIDDLE, "(x + 3)(x + 3) also makes 3x and 3x, which add to 6x."),
      m("2x + 6", DOUBLED, doubledWhy),
      m("x^2 + 6", "Doubled the 3, and lost the middle", "3 squared is 9, and the 6 belongs to the middle term, 6x."),
    ],
  },
  {
    id: "sq-x-minus-4",
    expression: "(x - 4)^2",
    answer: "x^2 - 8x + 16",
    tier: 2,
    category: "squares",
    mistakes: [
      m("x^2 - 16", MIDDLE, "(x − 4)(x − 4) also makes −4x and −4x, and −4 times −4 is +16."),
      m("x^2 + 16", MIDDLE, "(x − 4)(x − 4) also makes −4x and −4x, which add to −8x."),
      m("x^2 - 8x - 16", NEGNEG, "−4 times −4 is +16."),
    ],
  },
  {
    id: "sq-2x-plus-1",
    expression: "(2x + 1)^2",
    answer: "4x^2 + 4x + 1",
    tier: 3,
    category: "squares",
    mistakes: [
      m("4x^2 + 1", MIDDLE, "(2x + 1)(2x + 1) also makes 2x and 2x, which add to 4x."),
      m("2x^2 + 4x + 1", COEF, "2x times 2x is 4x²."),
      m("4x + 2", DOUBLED, doubledWhy),
    ],
  },
  {
    id: "sq-conjugates",
    expression: "(x + 5)(x - 5)",
    answer: "x^2 - 25",
    tier: 3,
    category: "squares",
    mistakes: [
      m("x^2 + 25", SIGN, "5 times −5 is −25."),
      m("x^2 - 10x - 25", "Added a middle term", "−5x and +5x cancel out."),
      m("2x", "Added instead of multiplying", "x + 5 plus x − 5 is 2x, but these are being multiplied."),
    ],
  },
  {
    id: "sq-x-plus-1-x-plus-2",
    expression: "(x + 1)(x + 2)",
    answer: "x^2 + 3x + 2",
    tier: 2,
    category: "squares",
    mistakes: [
      m("x^2 + 2", MIDDLE, "The outer and inner products, 2x and x, add to 3x."),
      m("x^2 + 2x + 2", "Missed one product", "There are two middle products, 2x and x, which add to 3x."),
      m("x^2 + 3x + 3", "Added the numbers", "The last term is 1 times 2, not 1 plus 2."),
    ],
  },
  {
    id: "sq-minus-x2",
    expression: "(x + 1)^2 - x^2",
    answer: "2x + 1",
    tier: 3,
    category: "squares",
    mistakes: [
      m("1", MIDDLE, "(x + 1)² is x² + 2x + 1, so the 2x is still there."),
      m("2x^2 + 2x + 1", "Added the x²", "The x² is taken away, so it cancels."),
      m("2x + 2", DOUBLED, doubledWhy),
    ],
  },
];
