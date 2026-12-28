# core/numberline: numbers and rays that move

Pure logic for number-line activities (no React, no DOM). The UI lives in `src/components/numberline/`.
Two modules use both: `sign-flip` (a sandbox) and `flip-quest` (puzzles).

## API (everything from `core/numberline`)

**Moving numbers (`transform.ts`)**

| Name                                       | What it does                                                                             |
| ------------------------------------------ | ---------------------------------------------------------------------------------------- |
| `Op`, `Relation`                           | `"multiply" \| "divide" \| "add"`, and `"<" \| ">" \| "="`                               |
| `transform(op, k, x)`                      | Where x lands. `undefined` when dividing by 0, never `NaN` or `Infinity`                 |
| `inverse(op, k, y)`                        | The number that lands at y                                                               |
| `relation(x, y)`                           | Compares, treating differences under `EPS` (1e-9) as equal                               |
| `factorOf(op, k)`, `applyFactor(op, f, x)` | The amount to animate: `1/k` for divide, so points glide through 0 instead of flying off |
| `caption(op, k)`, `fmt(n)`                 | One line on why, and a number with at most 2 decimals                                    |

**Rays (`ray.ts`)**: a `Ray` is `{dir: "lt" | "gt", end, closed}`.

- `contains(ray, v)`, `toTex(ray, label)` (`"x \le 3"`), `rayTex(ray)` (the symbol alone).
- `applyOp(ray, op, k)` moves the whole ray. A negative multiplier reverses it. `null` when 0 is involved.

**Inequalities (`problems.ts`)**

- `RAY_PROBLEMS`: each has the left side `{m, c}`, the ray it must land in, steps that solve it, and the answer.
- `applyToLinear`, `linearTex`, `isIsolated`, `nextMove` (for hints), `solveWith`.
- `BOSS`, `holdsAt`, `leftSideAt`, `isBossMismatch`: a wrong answer to check by testing numbers.

**Questions (`predict.ts`)**: `makePredictItems(seed, "positive" | "mixed", n)` and
`answerFor({a, b, op, k})`, which gives `"same"`, `"flip"`, `"equal"`, or `null` when it can't be done.

**Hidden machines (`machines.ts`)**: `makeMachines(seed)` gives one slide, one stretch and one spin;
`runMachine(m, x)`; `classify([p, q])` works out the kind from two probes. `PAR_PROBES` is 2.
Never put a machine's `k` or `c` in params, labels or the DOM.

**False claims (`claims.ts`)**: `CLAIMS`, `claimById`, `isCounterexample(claim, setting)`.
A claim is a `hypothesis` (is this setting one it talks about?) and a `conclusion` (does it hold?).

**Seeds (`prng.ts`, `code.ts`)**: `mulberry32`, `hashString`, `streamFor(purpose, seed)`, `pick`, `shuffle`,
and `completionCode(seed)`. The code is a classroom convenience, not security.

## UI (everything from `components/numberline`)

- `ScalarLine`: the line, with any of two numbers (`a`, `b`), a `ray`, and a `testPoint`. It draws them moved by
  `op` and `shownK`. It fills the Stage, or takes a `height` in pixels to be a strip. Must be inside a `Stage`.
- `useAnimatedK(target, op, fromRest)`: returns `[shownK, moving]`. Jumps when reduced motion is on.
- `RelationOverlay`: the original relation, the operation, and the live relation.
- `RayLayer`, `Trail`: the pieces, for drawing inside a Mafs scene.
- `identityK`, `opTex`, `fmtMoney`, `moneyTex`, `MONEY_NAMES`, `DOLLARS`.

## How to add a new number-line puzzle

1. **Another inequality:** add an entry to `RAY_PROBLEMS` with its steps and answer, then add its answer to the list
   in `numberline.test.ts`. The tests check the steps, the hints, and that the answer agrees with the original.
   Keep every ray's end within 17, the edge of the line in `flip-quest`.
2. **Another false claim:** add it to `CLAIMS` with a new `ClaimId`, and a counterexample to the tests. TypeScript
   then asks for its wording in `flip-quest/strings.ts`. Add it to `CLAIM_ORDER` in `flip-quest/index.tsx`.
3. **A new kind of puzzle:** put the rules in a new file here, with tests. Take a seed, and draw random choices from
   `streamFor("your-puzzle", seed)` so existing puzzles keep their questions. Then build the screen from
   `ScalarLine` and `useAnimatedK`. Modules can't import from each other, so anything two of them need belongs here
   or in `components/numberline`.

Let students commit to an answer before anything moves. The surprise is the lesson.

## Next

Mystery Machine, an activity about functions, can start from `machines.ts` ([roadmap](../../../docs/ROADMAP.md#new-activities)).
