# Number puzzles

The rules for the number puzzles: small puzzles where students reason their way to the answer. They're ordinary activities, so [Adding an activity](ADDING_ACTIVITIES.md) and [Practice sets](PRACTICE.md) apply too. This page says what's particular to them.

- [The Learn page](#the-learn-page)
- [Practice](#practice)
- [Making puzzles](#making-puzzles)
- [Scoring](#scoring)
- [Look and use](#look-and-use)
- [Shared code](#shared-code)
- [Before it's done](#before-its-done)

Seven are planned: `odd-sum-out`, `signs-wanted`, `crossed-facts`, `target-rings`, `common-ground`, `knight-errands` and `go-the-distance`. `knight-errands`, `odd-sum-out`, `signs-wanted` and `crossed-facts` are built. Copy the first for a board, `signs-wanted` for signs and either of the others for numbers. How far each has got is in [the roadmap](ROADMAP.md#new-activities).

## The Learn page

1. **Open with a question.** Not a rule, and not a name.
2. **Students play, guess, and try to break their guess.**
3. **Then they see why it must be true,** in a short walk-through.
4. **Names and rules come last.**

Nothing is scored.

After the walk-through, **New puzzle** makes another at a level the student chooses, with the same maker practice uses.

**A share link brings back the same puzzle.** Keep the puzzle itself in a `text` param, not its seed: a seed gives a different puzzle as soon as the maker changes, and links already shared must keep working. Mark the param `teacherOnly`, and check what it holds as carefully as a response, because anyone can edit a link.

## Practice

**Every puzzle has five levels, and most have one way to practice.** Harder levels are enough. In `practice.ts`: `tries: null`, and no `modes`. In `meta.ts`: `practice: { levels: 5 }`.

- **Nothing is marked until the whole puzzle is sent.** A wrong one counts as a try, and the student keeps their work and goes on. Marking each part as it's finished would let students fix everything before sending, and every set would score 100% the first time. A click the rules never allow is refused straight away, such as a step in Knight Errands that isn't a knight's move. That says nothing about whether the route is right.
- **Hints are there for anyone who wants one,** and each is reported.

### Spot the mistake

Two puzzles have it as a second way, because solving them can hide a misunderstanding:

| Puzzle | What solving can hide | What students judge instead |
|---|---|---|
| `common-ground` | The walls can lead a student through without knowing why two numbers share a factor | A classmate's reasons, such as "9 and 15 are open because both are multiples of 3" |
| `go-the-distance` | Starting the ruler at 1, or calling a line 3 across and 4 up "7 long" | How a classmate measured or worked out each line |

These use `puzzleModes` (ids `solve` and `spot`), and `practice: { levels: 5, ways: 2 }`. The page is [`SpotSteps`](PRACTICE.md#modes):

- Exactly one step is wrong, and it changes the result.
- Only one of the three reasons offered is true, even arguably.
- Where the mistake comes varies. Share the places out with `evenMix`.

**For the other five, it would only check the arithmetic or the rules again,** which solving already does. Knight Errands' last level asks whether it can be done at all, so it covers that too.

**Can It Be Done? isn't one of the seven,** and has both ways too. It's a proof activity, so judging someone's reason is the point of it.

_The teacher decided this on 2026-12-28. It replaces anything in an earlier prompt about "With help", "On your own", or Spot the mistake in every puzzle._

## Making puzzles

- **A solver proves there's exactly one answer,** unless the level is about whether there is one. It sees only what a student sees.
- **The checker tests the rules.** It never compares with a stored answer, and the problem doesn't hold one.
- **The checker treats every response as untrusted:** the wrong shape, too long, out of range, or for another mode. Leave out parts that aren't filled in, because a `null` is refused.
- **`practice.examples.ts` works out answers and difficulty a different way from `practice.ts`.** Trying every possibility is slow but hard to get wrong, so it suits small puzzles.
- **Makers are fast.** The tests make 6,000 puzzles for each level and mode, with 60 seconds for each. Leave out impossible choices early, instead of checking at the end.
- **Every puzzle is made by our code.** Never copy one from a book or website, in code, tests or docs.

## Scoring

An activity reports what [the practice contract](../src/core/practice/types.ts) already asks for: right or not, mistakes and hints. **It knows nothing about points.** Class mode decides those, and scored practice for each class is planned there, as [Phase 2.4](ROADMAP.md#next).

## Look and use

- Works at 1366 × 768 and on a phone, by touch, mouse and keyboard.
- Anything to press is at least 44 px each way.
- Never color alone: add an icon, a word or a shape.
- Respects reduced motion.
- **Students click, and never type.**

## Shared code

Add to it only what at least two puzzles need.

**`src/core/puzzles/`** is for makers and checkers. It's plain code, because the server runs it too.

| Name | What it does |
|---|---|
| `findAnswers` | Searches for answers a piece at a time, and stops at two |
| `tryPuzzle` | One try: build a finished puzzle, count its answers, check its level. Null if it fails, so `drawDistinct` tries again |
| `puzzleModes`, `puzzleModeOf` | The two modes, for a puzzle with Spot the mistake, and which one was asked for |
| `wholeNumbers` | Reads an untrusted list of whole numbers |
| `threeReasons`, `parseSpotted`, `checkSpotted`, `SPOT_MISTAKES` | Everything Spot the mistake needs except the steps |
| `walkProblem` | What's wrong with a walk-through question, for tests |

**`src/components/puzzles/`** is for the page.

| Name | What it does |
|---|---|
| `Walkthrough` | Asks questions one at a time: a choice, feedback, then why |
| `NumberTray` | Numbers or signs to choose from |
| `HintButton` | Shows a hint, and reports it once. Pass `practice.useHint` to `onTake` |
| `useSquares` | Moves between squares with the arrow keys, and jumps over blank ones. Every square can be reached, wherever the blanks are |

`puzzles.test.ts` in `src/core/puzzles/` makes a tiny puzzle with all of the first group, from maker to checker. Start there.

In the two puzzles that have it, put `SpotSteps` inside `<div className="pz-spot">`. By itself its buttons can be as small as 40 px.

## Before it's done

- [ ] `meta.ts`, `index.tsx`, `thumbnail.tsx`, `practice.ts` and `practice.examples.ts`
- [ ] `npm run practice:list`, `npm test`, `npm run lint`, `npm run build` and `npm run test:e2e`
- [ ] Every level and mode looked at in both sizes, and one puzzle of each played to the end
- [ ] Its line in [the roadmap](ROADMAP.md), and the counts in [the README](../README.md) and [Practice sets](PRACTICE.md)
- [ ] The teacher told which skills, standards and `quick` times to confirm, and reminded to update their private standards document
- [ ] Not deployed or merged. The teacher does that
