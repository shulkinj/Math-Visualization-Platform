import { P, X_TILES, type Counts, type TileLevel } from "../../core/tiles";

/** One answer to a walkthrough question. Labels and feedback are TexText: maths between $…$. */
export interface WalkOption {
  label: string;
  correct: boolean;
  /** Shown when this answer is picked. */
  feedback: string;
}

export interface WalkStep {
  prompt: string;
  options: WalkOption[];
  /** Shown once the right answer is picked. */
  explain: string;
  /** Tile kinds to light up on the board once the step is answered. */
  highlight?: string[];
}

const polyTex = (counts: Counts) => P.toTex(P.fromCounts(counts, X_TILES), X_TILES.basis);
/** "x+2", "2x+1", "x", "3". */
const linTex = (a: number, c: number) =>
  [a ? `${a === 1 ? "" : a}x` : "", c ? `${c}` : ""].filter(Boolean).join("+") || "0";
const wrap = (a: number, c: number) => (a && c ? `(${linTex(a, c)})` : linTex(a, c));

/** "4", "4 or 6", "4, 6 or 9". */
const orList = (items: string[]) =>
  items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} or ${items.at(-1)}`;

const right = (label: string, feedback = "Yes!"): WalkOption => ({ label, correct: true, feedback });
const wrong = (label: string, feedback: string): WalkOption => ({ label, correct: false, feedback });

/** Drops answers that repeat another's label, and puts them in a fixed but varied order. */
function arrange(options: WalkOption[], seed: number): WalkOption[] {
  const seen = new Set<string>();
  const unique = options.filter((o) => !seen.has(o.label) && seen.add(o.label));
  const k = seed % unique.length;
  return [...unique.slice(k), ...unique.slice(0, k)];
}

/** Whether x² + bx + c can be made into a rectangle (two whole numbers add to b and multiply to c). */
const monicWorks = (b: number, c: number) => {
  for (let k = 0; k <= b; k++) if (k * (b - k) === c) return true;
  return false;
};

/** (x + p)(x + q) with p, q ≥ 1. */
function monicSteps(p: number, q: number, seed: number): WalkStep[] {
  const b = p + q;
  const c = p * q;
  // A new one to try without tiles: bump the smaller number.
  const [p2, q2] = [Math.min(p, q) + 1, Math.max(p, q)].sort((u, v) => u - v);
  const s2 = p2 + q2;
  const t2 = p2 * q2;
  const productOnly: [number, number] = [1, t2]; // multiplies right, adds wrong
  const sumOnly: [number, number] = p2 > 1 ? [p2 - 1, q2 + 1] : [p2 + 1, q2 - 1]; // adds right, multiplies wrong
  const pair = ([m, n]: [number, number]) => `$(x+${Math.min(m, n)})(x+${Math.max(m, n)})$`;
  return [
    {
      prompt: `Your rectangle is $(x+${p})$ by $(x+${q})$, and it has $${b}$ x-tiles. Where does the $${b}$ come from?`,
      options: arrange(
        [
          right(`$${p} + ${q}$`),
          // p × q is only a wrong answer when it isn't also b (as it is for 2 and 2).
          c !== b
            ? wrong(`$${p} \\times ${q}$`, `That's $${c}$. Count the x-tiles: they make two strips.`)
            : wrong(`$${b} + 1$`, "Count the x-tiles again: two strips, one on each side of the $x^2$."),
          wrong(
            `$${Math.max(p, q)}$, the longer strip`,
            "That's only one strip. There's another one along the other side.",
          ),
        ],
        seed,
      ),
      explain: `The x-tiles make two strips: $${p}$ along one side of the $x^2$ and $${q}$ along the other. $${p} + ${q} = ${b}$.`,
      highlight: ["x"],
    },
    {
      prompt: `And the $${c}$ one-tiles?`,
      options: arrange(
        [
          right(`$${p} \\times ${q}$`),
          c !== b
            ? wrong(`$${p} + ${q}$`, `That's $${b}$: the number of x-tiles. The 1-tiles fill a block, not a strip.`)
            : wrong(`$${c} + 1$`, "Count the 1-tiles in the corner block again."),
          p !== q
            ? wrong(`$${Math.max(p, q)} \\times ${Math.max(p, q)}$`, "Check the corner block: is it really square?")
            : wrong(`$${p} \\times ${q + 1}$`, `Check the corner block: it's $${p}$ by $${q}$.`),
        ],
        seed + 1,
      ),
      explain: `They fill the corner block, $${p}$ by $${q}$: $${p} \\times ${q} = ${c}$.`,
      highlight: ["1"],
    },
    {
      prompt: `Now without tiles. Which rectangle is $x^2+${s2}x+${t2}$?`,
      options: arrange(
        [
          right(pair([p2, q2]), "Yes! You don't need the tiles any more."),
          wrong(pair(productOnly), `That multiplies to $${t2}$, but $1 + ${t2} = ${1 + t2}$, not $${s2}$.`),
          wrong(
            pair(sumOnly),
            `That adds to $${s2}$, but $${sumOnly[0]} \\times ${sumOnly[1]} = ${sumOnly[0] * sumOnly[1]}$, not $${t2}$.`,
          ),
        ],
        seed + 2,
      ),
      explain: `Look for two numbers that add to $${s2}$ (the x-tiles) and multiply to $${t2}$ (the 1-tiles): $${p2}$ and $${q2}$.`,
    },
  ];
}

/** Any rectangle (a1·x + c1) by (a2·x + c2). */
function generalSteps(a1: number, c1: number, a2: number, c2: number, seed: number): WalkStep[] {
  const sq = a1 * a2;
  const mid = a1 * c2 + a2 * c1;
  const ones = c1 * c2;
  const tex = (k2: number, k1: number, k0: number) => polyTex({ x2: k2, x: k1, "1": k0 });
  const sides = `$${wrap(a1, c1)}$ by $${wrap(a2, c2)}$`;
  const steps: WalkStep[] = [];
  if (sq === 0 && a1 === 0 && a2 === 0) return []; // only 1-tiles: nothing about x to ask
  if (sq > 0) {
    steps.push({
      prompt: `Your rectangle is ${sides}. How many $x^2$-tiles does that take?`,
      options: arrange(
        [
          right(`$${a1} \\times ${a2} = ${sq}$`),
          ...(a1 + a2 !== sq
            ? [wrong(`$${a1} + ${a2} = ${a1 + a2}$`, "Each x along the top meets each x down the side.")]
            : []),
          ...(sq !== 1 ? [wrong("$1$", "Look again: there's more than one big square.")] : []),
        ],
        seed,
      ),
      explain: `Every $x$ across the top meets every $x$ down the side, and each meeting is an $x^2$-tile: $${a1} \\times ${a2} = ${sq}$.`,
      highlight: ["x2"],
    });
  } else {
    const [k, a, c] = a1 === 0 ? [c1, a2, c2] : [c2, a1, c1];
    steps.push({
      prompt: `Your rectangle is ${sides}. What does that mean?`,
      options: arrange(
        [
          right(`$${k}$ rows of $${linTex(a, c)}$`),
          wrong(`$${k}$ rows of $${linTex(a * k, c * k)}$`, `That's the whole collection, not one row. Count one row.`),
          wrong(`$${linTex(a, c)}$ rows of $${k}$`, "Close: check which side is which."),
        ],
        seed,
      ),
      explain: `Each row is $${linTex(a, c)}$ long, and there are $${k}$ of them: $${k}(${linTex(a, c)}) = ${linTex(a * k, c * k)}$.`,
      highlight: ["x"],
    });
  }
  const options = [
    right(`$${tex(sq, mid, ones)}$`),
    wrong(`$${tex(sq, 0, ones)}$`, "You've multiplied the firsts and the lasts. What about the x-tiles in between?"),
    wrong(
      `$${tex(sq, c1 + c2, ones)}$`,
      `The x-tiles aren't $${c1} + ${c2}$: each $x$ meets each number on the other side.`,
    ),
    wrong(`$${tex(sq, mid + 1, ones)}$`, "Count the x-tiles on your board again."),
  ].filter((o, i) => i === 0 || o.label !== `$${tex(sq, mid, ones)}$`);
  steps.push({
    prompt: `Multiply the sides: $${wrap(a1, c1)}${wrap(a2, c2)} = ?$`,
    options: arrange(options.slice(0, 3), seed + 1),
    explain: `Every piece of the width times every piece of the height is one tile. That gives your collection back: $${tex(sq, mid, ones)}$.`,
  });
  return steps;
}

/** x² + bx + c with no rectangle: why not, and what would fix it. */
function impossibleSteps(b: number, c: number, seed: number): WalkStep[] {
  const pairs = Array.from({ length: Math.floor(b / 2) + 1 }, (_, k) => [k, b - k] as const).filter(([k]) => k > 0);
  const products = pairs.map(([m, n]) => m * n);
  // Pairs whose products are closest to c make the most tempting wrong answers.
  const tempting = [...pairs].sort((u, v) => Math.abs(u[0] * u[1] - c) - Math.abs(v[0] * v[1] - c)).slice(0, 3);
  const steps: WalkStep[] = [
    {
      prompt: `If it worked, it would be $(x+p)(x+q)$. What would $p + q$ have to be?`,
      options: arrange(
        [
          right(`$${b}$`),
          wrong(`$${c}$`, "That's the number of 1-tiles. Which tiles make the two strips?"),
          wrong(`$${b + c}$`, "Only the x-tiles make the strips beside the $x^2$."),
        ],
        seed,
      ),
      explain: `The $${b}$ x-tiles would make the two strips, so $p + q = ${b}$.`,
      highlight: ["x"],
    },
    {
      prompt: "And $p \\times q$?",
      options: arrange(
        [
          right(`$${c}$`),
          wrong(`$${b}$`, "That's $p + q$. What fills the corner block?"),
          wrong(`$${b * c}$`, "Just the corner block: how many 1-tiles fill it?"),
        ],
        seed + 1,
      ),
      explain: `The $${c}$ one-tiles would fill the $p$ by $q$ corner, so $p \\times q = ${c}$.`,
      highlight: ["1"],
    },
  ];
  if (pairs.length) {
    steps.push({
      prompt: `Which whole numbers add to $${b}$ and multiply to $${c}$?`,
      options: [
        ...tempting.map(([m, n]) =>
          wrong(`$${m}$ and $${n}$`, `$${m} + ${n} = ${b}$, but $${m} \\times ${n} = ${m * n}$, not $${c}$.`),
        ),
        right("None of them", "Right: that's why no rectangle exists."),
      ],
      explain: `The pairs that add to $${b}$ multiply to ${orList([...new Set(products)].map((n) => `$${n}$`))}. None of those is $${c}$, so the tiles can never make a rectangle.`,
    });
    // The nearest number of 1-tiles that would work.
    const fix = [...new Set(products)].sort((u, v) => Math.abs(u - c) - Math.abs(v - c) || u - v)[0];
    const [m, n] = pairs.find(([u, v]) => u * v === fix)!;
    const decoys = [c + 1, c - 1, c + 2, c - 2, c + 3, c + 4]
      .filter((t) => t >= 0 && t !== fix && !monicWorks(b, t))
      .slice(0, 2)
      .map((t) =>
        wrong(
          `$${polyTex({ x2: 1, x: b, "1": t })}$`,
          `Still stuck: no two numbers add to $${b}$ and multiply to $${t}$.`,
        ),
      );
    steps.push({
      prompt: "Change only the number of 1-tiles to make a rectangle possible. Which works?",
      options: arrange([right(`$${polyTex({ x2: 1, x: b, "1": fix })}$`), ...decoys], seed + 3),
      explain: `$${m} + ${n} = ${b}$ and $${m} \\times ${n} = ${fix}$, so $${polyTex({ x2: 1, x: b, "1": fix })} = (x+${m})(x+${n})$.`,
    });
  }
  return steps;
}

/**
 * Questions to think through once a challenge level is done, made from the
 * level's maths so they work for a teacher's own examples too. Empty if there's
 * nothing sensible to ask.
 */
export function walkthrough(level: TileLevel, seed = 0): WalkStep[] {
  const { x2 = 0, x = 0, "1": ones = 0 } = level.counts;
  if (!level.answer) return x2 === 1 ? impossibleSteps(x, ones, seed) : [];
  const { w, h } = level.answer;
  const [a1, c1, a2, c2] = [w.x ?? 0, w["1"] ?? 0, h.x ?? 0, h["1"] ?? 0];
  if (a1 === 1 && a2 === 1 && c1 > 0 && c2 > 0) return monicSteps(Math.min(c1, c2), Math.max(c1, c2), seed);
  return generalSteps(a1, c1, a2, c2, seed);
}
