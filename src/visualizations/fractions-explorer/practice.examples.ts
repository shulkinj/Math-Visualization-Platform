import { definePracticeExamples } from "../../core/practice";
import {
  answer,
  applyMove,
  candidateMoves,
  fewestMoves,
  gcd,
  isDone,
  parseProblem,
  startState,
  type FState,
  type Move,
  type Problem,
} from "./logic";
import practice from "./practice";

const read = (text: string): Problem => {
  const r = parseProblem(text);
  if (!r.ok) throw new Error(r.error);
  return r.problem;
};

const known = new Map<string, Move[]>();
/** A shortest path, found by always playing a move that gets one closer. */
function path(text: string): Move[] {
  const before = known.get(text);
  if (before) return before;
  const p = read(text);
  let s: FState = startState(p);
  const moves: Move[] = [];
  for (let left = fewestMoves(p); left !== null && left > 0; left--) {
    const step = candidateMoves(p, s)
      .map((m) => ({ m, r: applyMove(p, s, m) }))
      .find(({ r }) => r.ok && (isDone(p, r.state) || fewestMoves(p, r.state, left! - 1) === left! - 1));
    if (!step?.r.ok) break;
    moves.push(step.m);
    s = step.r.state;
  }
  known.set(text, moves);
  return moves;
}

export default definePracticeExamples(practice, {
  solve: ({ problem }) => ({ moves: path(problem) }),

  wrong({ problem }) {
    const p = read(problem);
    const { a, b } = p;
    const out: { response: { moves: Move[] }; mistake: string | null }[] = [];
    const add = (mistake: string | null, ...moves: Move[]) => out.push({ response: { moves }, mistake });
    if (path(problem).length > 1) add(null, ...path(problem).slice(0, -1));
    if (p.op === "mul") {
      const across: Move = { kind: "across" };
      add("miscounted-when-multiplying", across, { kind: "count", guess: { n: a.n + b!.n, d: a.d + b!.d } });
      // For halves, adding the bottoms happens to give the right number.
      if (a.d + b!.d !== a.d * b!.d)
        add("miscounted-when-multiplying", across, { kind: "count", guess: { n: a.n * b!.n, d: a.d + b!.d } });
    } else if (b && a.d !== b.d) {
      add("combined-different-size-pieces", { kind: "combine" });
      if (p.op === "add") add("added-tops-and-bottoms", { kind: "naive" });
    }
    const wrongGroup = [2, 3, 4, 5, 6].find((k) => a.d % k === 0 && a.n % k !== 0);
    if (wrongGroup) add("used-a-group-that-does-not-fit", { kind: "group", which: "a", k: wrongGroup });
    return out;
  },

  // Splitting the first fraction and grouping it straight back changes nothing.
  long({ problem }) {
    const p = read(problem);
    const detour: Move[] = [
      { kind: "split", which: "a", k: 2 },
      { kind: "group", which: "a", k: 2 },
    ];
    let s = startState(p);
    for (const m of detour) {
      const r = applyMove(p, s, m);
      if (!r.ok || isDone(p, r.state)) return null;
      s = r.state;
    }
    return { moves: [...detour, ...path(problem)] };
  },

  misfit({ problem }, level) {
    const p = read(problem);
    const { a, b } = p;
    const moves = path(problem).length;
    if (moves === 0) return "can't be finished";
    const shared = b ? (a.d * b.d) / gcd(a.d, b.d) : 0;
    const splits = path(problem).filter((m) => m.kind === "split").length;
    const q = answer(p);
    if (q.n <= 0) return "the answer isn't more than 0";
    switch (level) {
      case 1:
      case 2:
        if (p.op !== "reduce" || a.n >= a.d) return "should simplify a fraction under 1";
        if (moves !== 1) return "one group should be enough";
        return level === 2 && gcd(a.n, a.d) < 4 ? "too easy" : null;
      case 3:
        return (p.op === "add" || p.op === "sub") && a.d === b!.d && splits === 0 ? null : "pieces should match";
      case 4:
        return a.d !== b!.d && splits === 1 && shared === Math.max(a.d, b!.d) ? null : "should split just one";
      case 5:
        return splits >= 2 && shared > Math.max(a.d, b!.d) ? null : "should split both";
      case 6:
        return p.op === "mul" && a.d * b!.d <= 36 ? null : "should multiply small pieces";
      case 7:
        return p.op === "div" && q.d === 1 && q.n > 1 ? null : "should fit evenly";
      default:
        return p.op === "div" && q.d > 1 ? null : "should leave some over";
    }
  },
});
