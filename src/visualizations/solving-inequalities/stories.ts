import type { Order } from "../../core/algebra";
import { pick, shuffle } from "../../core/math/random";
import { ask, type Choice, type Draft } from "../../core/solving";

/** Situations an inequality describes. No names, so nobody in a class is singled out. */

interface Story {
  text: string;
  /** What x counts: "sales". */
  x: string;
  /** x can only be a whole number. */
  counted: boolean;
  left: string;
  /** The left side with its numbers in each other's places. */
  mixedUp: string;
  rel: Order;
  right: number;
  /** Where the two sides are equal. */
  edge: number;
  /** x grows as the left side shrinks. */
  falls?: boolean;
}

const AT_LEAST = { ">=": "at least", ">": "more than", "<=": "at most", "<": "less than" } as const;
const orders: Order[] = [">=", ">", "<=", "<"];
const other = { ">=": "<=", ">": "<", "<=": ">=", "<": ">" } as const;
const loose = { ">=": ">", ">": ">=", "<=": "<", "<": "<=" } as const;

export const STORIES = ["pay", "savings", "ride", "card", "tank", "tickets"] as const;
export type StoryName = (typeof STORIES)[number];

function tell(rand: () => number, name: StoryName): Story {
  const whole = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
  const rising = (start: number, each: number, right: number) => ({
    left: `${start} + ${each}x`,
    mixedUp: `${each} + ${start}x`,
    right,
    edge: (right - start) / each,
  });
  switch (name) {
    case "pay": {
      const [start, each, rel] = [whole(4, 9) * 5, whole(3, 8), pick(rand, [">=", ">"] as const)];
      const right = start + each * whole(4, 9) + whole(0, 2);
      return {
        ...rising(start, each, right),
        x: "sales",
        counted: true,
        rel,
        text: `A salesperson is paid $${start} a week, plus $${each} for each sale. They want to be paid ${AT_LEAST[rel]} $${right} this week.`,
      };
    }
    case "savings": {
      const [start, each, rel] = [whole(2, 6) * 5, whole(4, 9), pick(rand, [">=", ">"] as const)];
      const right = start + each * whole(4, 8) + whole(0, 3);
      return {
        ...rising(start, each, right),
        x: "weeks",
        counted: true,
        rel,
        text: `A student has $${start} and saves $${each} every week. They need ${AT_LEAST[rel]} $${right} for a trip.`,
      };
    }
    case "ride": {
      const [start, each, rel] = [whole(5, 9), whole(2, 4), pick(rand, ["<=", "<"] as const)];
      const right = start + each * whole(4, 12);
      return {
        ...rising(start, each, right),
        x: "miles",
        counted: false,
        rel,
        text: `A ride costs $${start}, plus $${each} for each mile. A rider wants to spend ${AT_LEAST[rel]} $${right}.`,
      };
    }
    case "card": {
      const [each, rel, keep] = [whole(6, 9), pick(rand, [">=", ">"] as const), whole(5, 15)];
      const start = keep + each * whole(3, 7) + whole(0, 3);
      return {
        left: `${start} - ${each}x`,
        mixedUp: `${each} - ${start}x`,
        right: keep,
        edge: (start - keep) / each,
        falls: true,
        x: "lunches",
        counted: true,
        rel,
        text: `A lunch card has $${start} on it, and each lunch costs $${each}. There has to be ${AT_LEAST[rel]} $${keep} left on the card.`,
      };
    }
    case "tank": {
      const [each, rel, left] = [whole(2, 6), pick(rand, orders), whole(5, 20)];
      const start = left + each * whole(4, 12);
      return {
        left: `${start} - ${each}x`,
        mixedUp: `${each} - ${start}x`,
        right: left,
        edge: (start - left) / each,
        falls: true,
        x: "minutes",
        counted: false,
        rel,
        text: `A tank holds ${start} gallons and drains ${each} gallons every minute. When does it have ${AT_LEAST[rel]} ${left} gallons left?`,
      };
    }
    case "tickets": {
      const [people, fee, rel] = [whole(3, 6), whole(2, 4), pick(rand, ["<=", "<"] as const)];
      const price = whole(5, 11);
      const right = people * (price + fee);
      return {
        left: `${people}(x + ${fee})`,
        mixedUp: `${people}x + ${fee}`,
        right,
        edge: price,
        x: "dollars",
        counted: false,
        rel,
        text: `A group buys ${people} tickets, and each one has a $${fee} fee added. They want to spend ${AT_LEAST[rel]} $${right} in all.`,
      };
    }
  }
}

const WHAT: Record<string, string> = {
  sales: "the number of sales",
  weeks: "the number of weeks",
  miles: "the number of miles",
  lunches: "the number of lunches",
  minutes: "the number of minutes",
  dollars: "the price of one ticket in dollars, before the fee",
};
const show = (text: string) => `$${text.replace("<=", "\\le").replace(">=", "\\ge")}$`;

/** What the solutions mean in the story. */
function meaning({ x, counted, rel, edge, falls }: Story): Choice[] {
  const low = rel.startsWith(">") !== !!falls; // the solutions start at the edge and go up
  const strict = !rel.endsWith("=");
  const say = (from: boolean, n: number | string) => `${from ? "At least" : "At most"} ${n} ${x}`;
  if (counted) {
    // The first whole number that works, counting in from the edge.
    const n = low ? (strict ? Math.floor(edge) + 1 : Math.ceil(edge)) : strict ? Math.ceil(edge) - 1 : Math.floor(edge);
    return [
      { text: say(low, n) },
      { text: say(low, low ? n - 1 : n + 1), mistake: "story-just-outside" },
      { text: say(!low, n), mistake: "story-sign-backwards" },
    ];
  }
  const measure = (from: boolean, including: boolean) =>
    `${edge} ${x} ${including ? "or" : ""} ${from ? "more" : "less"}`.replace("  ", " ");
  const words = (from: boolean, including: boolean) =>
    including ? measure(from, true) : `${from ? "More" : "Less"} than ${edge} ${x}`;
  return [
    { text: words(low, !strict) },
    { text: words(!low, !strict), mistake: "story-sign-backwards" },
    { text: `Exactly ${edge} ${x}`, mistake: "gave-one-answer" },
  ];
}

export function storyFor(rand: () => number, name: StoryName): Draft | null {
  const s = tell(rand, name);
  if (s.right > 99 || s.edge < 2) return null;
  const write = (left: string, rel: Order) => show(`${left} ${rel} ${s.right}`);
  const wrong = [
    { text: write(s.left, other[s.rel]), mistake: "story-sign-backwards" },
    { text: write(s.mixedUp, s.rel), mistake: "story-mixed-up-numbers" },
    { text: write(s.left, loose[s.rel]), mistake: "story-exact-amount" },
  ];
  return {
    equation: `${s.left} ${s.rel} ${s.right}`,
    story: s.text,
    setup: ask(rand, `Let $x$ be ${WHAT[s.x]}. Which inequality fits the story?`, [
      { text: write(s.left, s.rel) },
      ...shuffle(rand, wrong).slice(0, 2),
    ]),
    mustAsk: ask(rand, "What does your answer mean in the story?", meaning(s)),
  };
}
