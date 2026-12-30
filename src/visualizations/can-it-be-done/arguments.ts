import { ALL_FLAWS, WITHOUT_LUCK, type FlawKind } from "./flaws";
import { colorsOf, luckiest, squaresOf, total, unluckiest, type Board, type Goal } from "./logic";
import {
  COLORS,
  goalSays,
  GRAB_STORIES,
  listColors,
  PAIR_STORIES,
  type GrabStoryId,
  type PairStoryId,
} from "./stories";

/*
 * A classmate's arguments, with room for one thing to be wrong. A bad reason leaves what the step says alone, so the
 * steps after it still stand. A wrong number is carried on, so the steps after it follow from what was said.
 */

export interface PairsPuzzle {
  kind: "pairs";
  story: PairStoryId;
  wants: readonly number[];
}
export interface GrabPuzzle {
  kind: "grab";
  story: GrabStoryId;
  /** How many there are of each of COLORS. */
  counts: readonly number[];
  goal: Goal;
}
export interface BoardPuzzle extends Board {
  kind: "board";
}
export type Puzzle = PairsPuzzle | GrabPuzzle | BoardPuzzle;

export interface Line {
  id: string;
  says: string;
  because: string;
  needs: readonly string[];
}
export interface Flaw {
  /** The step it replaces, then its own name: "no.tried". */
  id: string;
  kind: FlawKind;
  because: string;
  why: string;
  /** What would make it right, if it isn't the step's own reason. */
  fix?: string;
  /** What it says, if that's wrong too. */
  says?: string;
}
export interface Argument {
  claim: string;
  /** In one order that makes sense. */
  lines: readonly Line[];
  /** Other orders that make sense. */
  orders: readonly (readonly string[])[];
  flaws: readonly Flaw[];
  /** Steps that can be left out, so that exactly one other step is missing what it needs. */
  gaps: readonly string[];
  /** The step with a number that can be wrong. */
  counts?: { id: string; why: string };
  kinds: readonly FlawKind[];
}

/** Which argument it is, and the numbers the classmate found: a total, or light and dark squares. */
export interface Telling {
  arg: string;
  said: readonly number[];
}

const swap = (step: string, kind: FlawKind, because: string, why: string, more: Partial<Flaw> = {}): Flaw => ({
  id: `${step}.${more.id ?? kind}`,
  kind,
  because,
  why,
  ...(more.says && { says: more.says }),
  ...(more.fix && { fix: more.fix }),
});

/** The right numbers for an argument. */
export function truthFor(puzzle: Puzzle, arg: string): number[] {
  if (puzzle.kind === "pairs")
    return arg === "count" ? [total(puzzle.wants), total(puzzle.wants) / 2] : [total(puzzle.wants)];
  if (puzzle.kind === "grab") return arg === "few" ? [] : [total(unluckiest(puzzle.counts, puzzle.goal))];
  const { light, dark } = colorsOf(puzzle);
  return arg === "squares" ? [] : [light, dark];
}

function pairsArgument({ story, wants }: PairsPuzzle, { arg, said }: Telling): Argument {
  const w = PAIR_STORIES[story];
  const n = wants.length;
  const sum = {
    id: "total",
    says: `The numbers add to ${said[0]}.`,
    because: `${wants.join(" + ")} = ${said[0]}.`,
    needs: [],
  };
  const right = `${wants.join(" + ")} = ${total(wants)}.`;
  if (arg === "count") {
    const once = said.length === 2 && said[1] === said[0];
    return {
      claim: `Doing this takes ${said[1]} ${w.many}.`,
      lines: [
        sum,
        {
          id: "twice",
          says: `That counts every ${w.one} twice.`,
          because: `Each ${w.one} joins two ${w.all}, and both of them count it.`,
          needs: ["total"],
        },
        {
          id: "half",
          says: `So there are ${said[1]} ${w.many}.`,
          because: once ? `The total is the number of ${w.many}.` : `Half of ${said[0]} is ${said[1]}.`,
          needs: ["total", "twice"],
        },
      ],
      orders: [["total", "twice", "half"]],
      flaws: [
        swap(
          "twice",
          "untrue",
          `Each ${w.one} happens once.`,
          `Each ${w.one} joins two ${w.all}, so it's in both of their numbers. The total counts it twice.`,
          {
            id: "once",
            says: `That counts every ${w.one} once.`,
            fix: `Take half of ${total(wants)}. There are ${total(wants) / 2} ${w.many}.`,
          },
        ),
        swap(
          "twice",
          "tried",
          `I drew three ways, and every ${w.one} was counted twice.`,
          "Three drawings can't show it for every drawing. The next one could be different.",
        ),
      ],
      gaps: [],
      counts: {
        id: said[0] === total(wants) ? "half" : "total",
        why: said[0] === total(wants) ? `Half of ${said[0]} is ${said[0] / 2}.` : right,
      },
      kinds: WITHOUT_LUCK,
    };
  }
  return {
    claim: "This can't be done.",
    lines: [
      {
        id: "each",
        says: `Each ${w.one} adds 2 to the total.`,
        because: `It joins two ${w.all}, and counts once for each of them.`,
        needs: [],
      },
      {
        id: "even",
        says: "So the total has to be even.",
        because: "Adding 2 again and again always gives an even number.",
        needs: ["each"],
      },
      sum,
      { id: "no", says: "So it can't be done.", because: `${said[0]} is odd.`, needs: ["even", "total"] },
    ],
    orders: [
      ["each", "even", "total", "no"],
      ["total", "each", "even", "no"],
      ["each", "total", "even", "no"],
    ],
    flaws: [
      swap(
        "each",
        "tried",
        `I drew three ${w.many}, and each one added 2.`,
        `Three ${w.many} can't show it for every ${w.one}. The next one could be different.`,
      ),
      ...(wants.every((x) => x === 2)
        ? []
        : [
            swap(
              "each",
              "untrue",
              `Every ${w.each} here needs 2 ${w.many}.`,
              `They don't: look at the numbers. A ${w.one} adds 2 because there are two ${w.all} in it.`,
            ),
          ]),
      swap(
        "even",
        "untrue",
        `There's always an even number of ${w.many}.`,
        `There can be 3 ${w.many}, and 3 is odd. The total is even because each ${w.one} adds 2.`,
      ),
      swap(
        "even",
        "tried",
        "I drew four ways, and the total was even every time.",
        "Four drawings can't show it for every drawing. The next one could be different.",
      ),
      swap(
        "no",
        "tried",
        "I tried ten ways, and none of them worked.",
        "There are more than ten ways, and ten tries don't rule out the rest.",
      ),
      ...(n % 2
        ? [
            swap(
              "no",
              "untrue",
              `There are ${n} ${w.all}, and it never works with an odd number of ${w.all}.`,
              `It can work. With 3 ${w.all} who each need 2 ${w.many}, join everyone to everyone.`,
            ),
          ]
        : []),
      ...(new Set(wants).size > 1
        ? [
            swap(
              "no",
              "unfit",
              `Some ${w.all} need more ${w.many} than others.`,
              "They do, but different numbers can still work. What matters is that the total is odd.",
            ),
          ]
        : []),
    ],
    gaps: ["each", "even", "total"],
    counts: { id: "total", why: right },
    kinds: WITHOUT_LUCK,
  };
}

function grabArgument({ story, counts, goal }: GrabPuzzle, { arg, said }: Telling): Argument {
  const w = GRAB_STORIES[story];
  const want = goalSays(goal);
  const k = luckiest(goal);
  /** The color there's most of. */
  const top = counts.indexOf(Math.max(...counts));
  const color = COLORS[top].name;
  if (arg === "few")
    return {
      claim: `Take ${k} ${w.many} to be certain of ${want}.`,
      lines: [
        {
          id: "need",
          says: `You need at least ${k} ${w.many}.`,
          because: `Fewer than ${k} can't have ${want}.`,
          needs: [],
        },
        {
          id: "have",
          says: `There are enough ${color} ones.`,
          because: `There are ${counts[top]} ${color}, and you need ${k}.`,
          needs: [],
        },
        { id: "so", says: `So ${k} ${w.many} are enough to be certain.`, because: "", needs: ["need", "have"] },
      ],
      orders: [
        ["need", "have", "so"],
        ["have", "need", "so"],
      ],
      flaws: [
        swap(
          "so",
          "lucky",
          `The first ${k} you take could all be ${color}.`,
          "They could, with good luck. Certain means it works even with the worst luck.",
          {
            fix: `Plan for the unluckiest grab. It has ${total(unluckiest(counts, goal))} ${w.many}, so it takes 1 more than that.`,
          },
        ),
      ],
      gaps: [],
      kinds: ALL_FLAWS,
    };
  const [most] = said;
  const worst = unluckiest(counts, goal);
  const real = total(worst);
  const next: Line = {
    id: "next",
    says: `So ${most + 1} ${w.many} must have ${want}.`,
    because: `${most + 1} is more than ${most}.`,
    needs: ["add"],
  };
  const plan: Line = {
    id: "plan",
    says: "Think about the unluckiest grab.",
    because: "“Certain” means it works whichever ones you take.",
    needs: [],
  };
  const ends: Flaw[] = [
    swap(
      "next",
      "tried",
      `I took ${most + 1} ten times, and it worked every time.`,
      "Ten grabs can't show it for every grab. An unluckier one might not have come up.",
    ),
    swap(
      "next",
      "lucky",
      "alike" in goal
        ? `The first ${k} you take could all be ${color}.`
        : "The first 2 you take could be different colors.",
      "They could, with good luck. “Must” means it works even with the worst luck.",
    ),
    swap(
      "next",
      "unfit",
      `There are ${total(counts)} ${w.many} in ${w.place}, so you can take ${most + 1}.`,
      `There are, but that doesn't say what color the ${most + 1} you take will be.`,
    ),
  ];
  const shared = {
    claim: `Take ${most + 1} ${w.many} to be certain of ${want}.`,
    gaps: ["most", "add"],
    kinds: ALL_FLAWS,
  };
  const orders = [["plan", "most", "add", "next"]];
  if (!("alike" in goal)) {
    const second = counts.map((n, i) => [n, i]).sort((a, b) => b[0] - a[0])[1];
    const low = second[0] < counts[top];
    return {
      ...shared,
      lines: [
        plan,
        {
          id: "most",
          says: `Without ${want}, every ${w.one} you take is the same color.`,
          because: "Any other color would make 2 different ones.",
          needs: [],
        },
        {
          id: "add",
          says: `So the most you can have is ${most} ${w.many}.`,
          because: `There are ${counts[top]} ${color}, and no color has more.`,
          needs: ["most"],
        },
        next,
      ],
      orders,
      flaws: [
        ...ends,
        // The smaller number is carried on, so this one comes with it.
        ...(low && most === second[0]
          ? [
              swap(
                "add",
                "untrue",
                `There are ${second[0]} ${COLORS[second[1]].name}, and no color has more.`,
                `There are more ${color}: ${counts[top]} of them. The unluckiest grab is all ${color}.`,
                { id: "low", fix: `The most you can have is ${real} ${w.many}, so it takes ${real + 1}.` },
              ),
            ]
          : []),
        swap(
          "most",
          "tried",
          "That's how it was in three grabs I made.",
          "Three grabs can't show it for every grab. The next one could be different.",
        ),
      ],
    };
  }
  const short = counts.findIndex((n) => n < k - 1);
  const full = counts.map(() => k - 1);
  /** They forgot that there aren't enough of one color. */
  const forgot = short >= 0 && most === total(full);
  const grab = forgot ? full : worst;
  return {
    ...shared,
    lines: [
      plan,
      {
        id: "most",
        says: `Without ${want}, the most you can have is ${listColors(grab)}.`,
        because: `${short >= 0 ? `For every color, one more would make ${k}, or there are none left.` : `One more of any color would make ${k}.`}`,
        needs: [],
      },
      { id: "add", says: `That's ${most} ${w.many}.`, because: `${grab.join(" + ")} = ${most}.`, needs: ["most"] },
      next,
    ],
    orders,
    flaws: [
      ...ends,
      ...(forgot
        ? [
            swap(
              "most",
              "untrue",
              `There are at least ${k - 1} of every color.`,
              `There ${counts[short] === 1 ? "is" : "are"} only ${counts[short]} ${COLORS[short].name}, so you can't take ${k - 1}.`,
              {
                id: "limit",
                fix: `The most you can have is ${listColors(worst)}. That's ${real} ${w.many}, so it takes ${real + 1}.`,
              },
            ),
          ]
        : []),
      swap(
        "most",
        "unfit",
        `There are ${counts.length} colors.`,
        `There are, but that doesn't say how many of each color you can have. ${k} of one color is what has to be avoided.`,
      ),
    ],
    counts: { id: "add", why: `${worst.join(" + ")} = ${real}.` },
  };
}

function boardArgument(board: BoardPuzzle, { arg, said }: Telling): Argument {
  const left = squaresOf(board).length;
  const [light, dark] = said;
  const now = colorsOf(board);
  const pair: Line = {
    id: "pair",
    says: "Every domino covers one light square and one dark square.",
    because: "Two squares that touch are always different colors.",
    needs: [],
  };
  const count: Line = {
    id: "count",
    says: `This board has ${light} light squares and ${dark} dark ones.`,
    because: "That's what is left after the cuts.",
    needs: [],
  };
  const counts = { id: "count", why: `Count again. There are ${now.light} light squares and ${now.dark} dark ones.` };
  const kinds = WITHOUT_LUCK;
  if (arg === "squares")
    return {
      claim: "Dominoes can cover this board.",
      lines: [
        {
          id: "left",
          says: `The board has ${left} squares.`,
          because: `${board.rows} × ${board.cols} = ${board.rows * board.cols}, and ${board.cut.length} ${board.cut.length === 1 ? "was" : "were"} cut away.`,
          needs: [],
        },
        { id: "two", says: "Each domino covers 2 squares.", because: "That's the size of a domino.", needs: [] },
        {
          id: "fit",
          says: `So it takes ${left / 2} dominoes.`,
          because: `2 × ${left / 2} = ${left}.`,
          needs: ["left", "two"],
        },
        { id: "yes", says: "So dominoes can cover the board.", because: "", needs: ["fit"] },
      ],
      orders: [
        ["left", "two", "fit", "yes"],
        ["two", "left", "fit", "yes"],
      ],
      flaws: [
        swap(
          "yes",
          "unfit",
          `${left / 2} dominoes cover exactly ${left} squares.`,
          `They do, but only if the squares are in the right places. Here ${now.light} are light and ${now.dark} are dark, and each domino needs one of each.`,
          { fix: "Count the colors too. They aren't equal, so this board can't be covered." },
        ),
      ],
      gaps: [],
      kinds,
    };
  if (arg === "equal")
    return {
      claim: "Dominoes can cover this board.",
      lines: [
        pair,
        count,
        { id: "yes", says: "So dominoes can cover the board.", because: "", needs: ["pair", "count"] },
      ],
      orders: [
        ["pair", "count", "yes"],
        ["count", "pair", "yes"],
      ],
      flaws: [
        swap(
          "yes",
          "unfit",
          `${light} and ${dark} are equal.`,
          "They are, but some boards have equal numbers and still can't be covered. Equal numbers only mean that color doesn't rule it out.",
          { fix: "Show a way to cover it. This board has one." },
        ),
      ],
      gaps: [],
      kinds,
    };
  return {
    claim: "Dominoes can't cover this board.",
    lines: [
      pair,
      {
        id: "same",
        says: "So dominoes always cover as many light squares as dark ones.",
        because: "Each domino adds one of each.",
        needs: ["pair"],
      },
      count,
      {
        id: "no",
        says: "So dominoes can't cover the board.",
        because: `${light} and ${dark} aren't equal.`,
        needs: ["same", "count"],
      },
    ],
    orders: [
      ["pair", "same", "count", "no"],
      ["count", "pair", "same", "no"],
      ["pair", "count", "same", "no"],
    ],
    flaws: [
      swap(
        "pair",
        "tried",
        "I put down ten dominoes, and each one did.",
        "Ten dominoes can't show it for every domino. The next one could be different.",
      ),
      swap(
        "pair",
        "untrue",
        "Every row has as many light squares as dark ones.",
        "Some rows here don't. A domino covers one of each because the colors take turns.",
      ),
      swap("pair", "unfit", "A domino covers 2 squares.", "It does, but that doesn't say what color they are."),
      swap(
        "same",
        "tried",
        "I covered part of the board four times, and the numbers were equal every time.",
        "Four tries can't show it for every way. The next one could be different.",
      ),
      swap(
        "same",
        "untrue",
        "Every board has as many light squares as dark ones.",
        "This board doesn't. What's always equal is the number the dominoes cover, because each one covers one of each.",
      ),
      swap(
        "no",
        "tried",
        "I tried ten ways, and squares were left over every time.",
        "There are more than ten ways, and ten tries don't rule out the rest.",
      ),
      swap(
        "no",
        "untrue",
        "A board with cut squares can never be covered.",
        "Many can. Cut two squares that touch from a corner of a 4 by 4 board, and dominoes cover the rest.",
      ),
      swap(
        "no",
        "unfit",
        "Some squares touch only one or two others.",
        "They do, but so do the corners of every board that can be covered.",
      ),
    ],
    gaps: ["pair", "same", "count"],
    counts,
    kinds,
  };
}

/** The steps of an argument about a puzzle, using the numbers the classmate found. */
export function argumentFor(puzzle: Puzzle, telling: Telling): Argument {
  if (puzzle.kind === "pairs") return pairsArgument(puzzle, telling);
  return puzzle.kind === "grab" ? grabArgument(puzzle, telling) : boardArgument(puzzle, telling);
}
