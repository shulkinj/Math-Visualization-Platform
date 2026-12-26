import { pick, streamFor } from "../../core/math/random";
import { definePractice, drawDistinct, evenMix, type SkillId } from "../../core/practice";
import {
  answer,
  applyMove,
  fewestMoves,
  gcd,
  isDone,
  isReduced,
  MAX_DEN,
  parseProblem,
  startState,
  value,
  type Frac,
  type Move,
  type Op,
  type Problem,
  type Which,
} from "./logic";

export interface FractionProblem {
  /** Written as the activity's own Problem setting is, e.g. "3/4 + 1/6". */
  problem: string;
}
/**
 * The moves on the path so far. A finished path is right however long it is, but one with extra moves is marked as the
 * long way: these take so few that one extra matters. A path ending in a move the activity
 * refused is a wrong try.
 */
export interface FractionResponse {
  moves: Move[];
}

const LEVELS: { id: number; label: string; skill: SkillId }[] = [
  { id: 1, label: "Simplify in one step", skill: "frac.simplify" },
  { id: 2, label: "Simplify bigger fractions", skill: "frac.simplify" },
  { id: 3, label: "Add and subtract: same-size pieces", skill: "frac.add-same-size" },
  { id: 4, label: "Add and subtract: split one fraction", skill: "frac.add-different-size" },
  { id: 5, label: "Add and subtract: split both", skill: "frac.add-different-size" },
  { id: 6, label: "Multiply", skill: "frac.multiply" },
  { id: 7, label: "Divide: fits evenly", skill: "frac.divide" },
  { id: 8, label: "Divide: with some left over", skill: "frac.divide" },
];

/* ---------------------------------------------------------------- making problems */

const SYMBOL: Record<Op, string> = { add: "+", sub: "-", mul: "×", div: "÷", reduce: "" };
const text = (f: Frac) => (f.d === 1 ? `${f.n}` : `${f.n}/${f.d}`);
const write = (op: Op, a: Frac, b?: Frac) => (b ? `${text(a)} ${SYMBOL[op]} ${text(b)}` : text(a));
const upTo = (lo: number, hi: number) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
const lcm = (a: number, b: number) => (a / gcd(a, b)) * b;
const isPrime = (n: number) => n > 1 && upTo(2, n - 1).every((k) => n % k !== 0);

/** A fraction between 0 and 1 in lowest terms, with a bottom from the list. */
function proper(rand: () => number, bottoms: number[]): Frac {
  const d = pick(rand, bottoms);
  return {
    n: pick(
      rand,
      upTo(1, d - 1).filter((n) => gcd(n, d) === 1),
    ),
    d,
  };
}

/** One try at a problem for this level: null when the numbers drawn don't suit it. */
function draw(rand: () => number, level: number, op: Op): { op: Op; a: Frac; b?: Frac } | null {
  switch (level) {
    case 1:
    case 2: {
      const d = pick(rand, level === 1 ? upTo(4, 16) : upTo(8, 24));
      const a = { n: pick(rand, upTo(2, d - 1)), d };
      const g = gcd(a.n, a.d);
      // One group size does it, or several could be tried.
      return (level === 1 ? isPrime(g) : g > 1 && !isPrime(g)) ? { op, a } : null;
    }
    case 3: {
      const d = pick(rand, upTo(3, 12));
      return { op, a: { n: pick(rand, upTo(1, d - 1)), d }, b: { n: pick(rand, upTo(1, d - 1)), d } };
    }
    case 4:
    case 5: {
      const a = proper(rand, upTo(2, 12));
      const b = proper(rand, upTo(2, 12));
      const shared = lcm(a.d, b.d);
      const oneSplit = shared === Math.max(a.d, b.d);
      // Splitting goes up to 6 at a time.
      if (a.d === b.d || shared / Math.min(a.d, b.d) > 6 || shared > (level === 4 ? 12 : MAX_DEN)) return null;
      return oneSplit === (level === 4) ? { op, a, b } : null;
    }
    case 6:
      return { op, a: proper(rand, upTo(2, 6)), b: proper(rand, upTo(2, 6)) };
    default: {
      const whole = rand() < (level === 7 ? 0.4 : 0.2);
      const a = whole ? { n: pick(rand, [1, 2, 3]), d: 1 } : proper(rand, upTo(2, 8));
      const b = proper(rand, upTo(2, 8));
      const shared = lcm(a.d, b.d);
      if (shared > 24 || shared / a.d > 6 || shared / b.d > 6) return null;
      const q = answer({ op, a, b });
      return (level === 7 ? q.d === 1 && q.n > 1 && q.n <= 12 : q.d > 1) ? { op, a, b } : null;
    }
  }
}

const opsFor = (level: number): Op[] =>
  level <= 2 ? ["reduce"] : level <= 5 ? ["add", "sub"] : level === 6 ? ["mul"] : ["div"];

/* ---------------------------------------------------------------- reading and checking moves */

const MAX_MOVES = 60;
const small = (n: unknown): n is number => Number.isInteger(n) && (n as number) > 0 && (n as number) < 1000;

/** Keeps only the known parts of a move, or null. */
function readMove(raw: unknown): Move | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { kind, which, k, guess } = raw as Record<string, unknown>;
  switch (kind) {
    case "split":
    case "group":
      return ["a", "b", "r"].includes(which as string) && small(k) && k > 1 ? { kind, which: which as Which, k } : null;
    case "combine":
    case "naive":
    case "across":
      return { kind };
    case "count": {
      const g = guess as Partial<Frac> | null | undefined;
      return small(g?.n) && small(g?.d) ? { kind, guess: { n: g.n, d: g.d } } : null;
    }
    default:
      return null;
  }
}

/** Refused moves that show a misunderstanding, rather than a move that doesn't exist here. */
function mistakeIn(p: Problem, m: Move, which: Frac | null): string | undefined {
  if (m.kind === "naive" && p.op === "add") return "added-tops-and-bottoms";
  if (m.kind === "combine" && p.op !== "mul" && p.op !== "reduce") return "combined-different-size-pieces";
  if (m.kind === "group" && which && which.d % m.k === 0) return "used-a-group-that-does-not-fit";
  if (m.kind === "count" && p.op === "mul") return "miscounted-when-multiplying";
  return undefined;
}

const read = (text: string): Problem => {
  const r = parseProblem(text);
  if (!r.ok) throw new Error(`Not a fraction problem: ${text}`);
  return r.problem;
};
const skillFor = (p: Problem): SkillId =>
  p.op === "reduce"
    ? "frac.simplify"
    : p.op === "mul"
      ? "frac.multiply"
      : p.op === "div"
        ? "frac.divide"
        : p.a.d === p.b!.d
          ? "frac.add-same-size"
          : "frac.add-different-size";

export default definePractice<FractionProblem, FractionResponse>({
  skills: [...new Set(LEVELS.map((l) => l.skill))],
  levels: LEVELS.map(({ id, label }) => ({ id, label })),
  tries: null,
  // The activity explains each of these on the bars, so there's nothing to add for students.
  mistakes: {
    "added-tops-and-bottoms": { teacher: "Added the tops and added the bottoms" },
    "combined-different-size-pieces": { teacher: "Combined pieces of different sizes" },
    "used-a-group-that-does-not-fit": { teacher: "Simplified by a number that doesn't go into both top and bottom" },
    "miscounted-when-multiplying": { teacher: "Miscounted the pieces when multiplying" },
  },

  generate({ seed, level, count }) {
    const rand = streamFor(`practice-fractions-${level}`, seed);
    const ops = evenMix(rand, opsFor(level), count);
    return drawDistinct(count, (i) => {
      const p = draw(rand, level, ops[i]);
      if (!p) return null;
      // Bigger first when taking away.
      const [a, b] = p.op === "sub" && value(p.a) < value(p.b!) ? [p.b!, p.a] : [p.a, p.b];
      const problem = write(p.op, a, b);
      return parseProblem(problem).ok ? { problem } : null;
    });
  },

  parseResponse(raw) {
    const list = (raw as Partial<FractionResponse> | null)?.moves;
    if (!Array.isArray(list) || list.length === 0 || list.length > MAX_MOVES) return null;
    const moves = list.map(readMove);
    return moves.every((m) => m !== null) ? { moves } : null;
  },

  check({ problem }, { moves }) {
    const p = read(problem);
    const skills = [skillFor(p)];
    let state = startState(p);
    for (const [i, m] of moves.entries()) {
      const r = applyMove(p, state, m);
      if (!r.ok) {
        const target = m.kind === "group" ? { a: state.a, b: state.b, r: state.result }[m.which] : null;
        // Only the last move can be a wrong try: nothing follows a move that didn't happen.
        const mistake = i === moves.length - 1 ? mistakeIn(p, m, target) : undefined;
        return { correct: false, skills, detail: `Wrong move after ${i}`, ...(mistake ? { mistake } : {}) };
      }
      state = r.state;
    }
    const correct = isDone(p, state) && isReduced(answer(p));
    const steps = `${moves.length} ${moves.length === 1 ? "move" : "moves"}`;
    const long = correct && moves.length > 1 && fewestMoves(p, startState(p), Math.min(8, moves.length - 1)) !== null;
    return {
      correct,
      skills,
      ...(long && { longWay: true as const }),
      detail: correct ? `Reached ${text(answer(p))} in ${steps}` : `Not finished: ${steps}`,
    };
  },

  // Simplifying can take one move. The others take several, or a count of the pieces.
  quick: ({ problem }, correct) => (correct && read(problem).b ? 6 : 3),

  describe: ({ problem }) => (read(problem).b ? problem.replace("-", "−") : `Simplify ${problem}`),
});
