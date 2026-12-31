# Practice sets

A practice set is a series of problems made from a seed, with every answer checked. Anyone can do one on the Practice page (`#/practice`), where nothing is sent or saved. In class mode, a set is what a teacher assigns.

- [Try them](#try-them)
- [Adding an activity](#adding-an-activity)
- [Make an activity assignable](#make-an-activity-assignable)
- [What is checked for you](#what-is-checked-for-you)
- [Limits](#limits)
- [Sets to build next](#sets-to-build-next)

## Try them

Open `#/practice` for what guests see. To choose the seed and see what a teacher would, run `npm run dev` and open `http://localhost:5173/#/dev/practice`. It needs no account, saves nothing, and isn't part of the published site. "What the teacher would see" lists each answer and any mistake it recognized.

## Adding an activity

**Nothing extra is needed** beyond [the usual files](ADDING_ACTIVITIES.md), including its thumbnail. A new activity is open to guests, can be shared by link and can be exported, all without practice sets. The guest tests find it by themselves.

Add practice only if the activity has answers that can be right or wrong.

**Suggest practice modes for every new activity.** When planning one, propose which [modes](#modes) suit it and what each would look like, and let the teacher choose. Start from these questions:

| Ask                                                                        | If so, suggest                                 |
| -------------------------------------------------------------------------- | ---------------------------------------------- |
| Do students work something out in steps, and are there common wrong steps? | **Spot the mistake** and **Avoid the mistake** |
| Is playing freely the point, with an idea to take away?                    | **Explore**, then a question or two            |
| Can the same answer take more or fewer steps?                              | **Shortest path**                              |
| Is it one quick choice, or only for exploring?                             | One way to practice, or none. Say why          |

Students' clicks should be the answer wherever possible, not something they type.

**Number puzzles** have rules of their own, and most have only one way to practice: see [Number puzzles](PUZZLES.md).

## Make an activity assignable

1. **`practice.ts`**, in the activity's folder: makes the problems and checks the answers. `src/core/practice/types.ts` explains each part. It can't use React, the page, the clock or `Math.random()`, because the server runs it too. `src/visualizations/flip-quest/practice.ts` is the shortest example.
2. **`practice.examples.ts`**, beside it: right answers, known wrong answers, and what makes a problem fit its level. Work these out a different way from `practice.ts`, or they'll share its bugs. Only tests load it.
3. **Skills:** add any new ones to `src/core/practice/skills.ts`, with the Michigan standards they show. The teacher confirms the codes. A skill that fits no standard says why in `noStandard`. Never rename one, because ids are stored with students' work.
4. **The activity itself** gets an optional `practice` prop. When it's there, show `practice.problem`, hide the level picker, and call:
   - `submit(response)` as soon as the student answers, with `{ hold: true }` if something moves before the result should show, then `showResult()`
   - `useHint()` when they take a hint

   When it isn't there, change nothing.

5. **`practice: { levels: 6, ways: 2 }`** in the activity's `meta.ts`, with how many levels and modes it has (leave `ways` out if there's one). That puts it on the Practice page, with "Assign to a class" beside it.
6. Run `npm run practice:list`, which tells the server about it, then `npm test`.
7. **Update the teacher's standards document** with what the activity covers. It's private, so it isn't linked here.

### Modes

An activity can offer several ways to work on the same levels, so students can be given different ones. List them in `modes`, easiest first, and `generate` gets the chosen `mode`. Leave `modes` out if there's only one way. Every mode must work at every level.

Solving Equations and Solving Inequalities have the same four:

| Mode                 | What students do                                                       | What counts as right                         |
| -------------------- | ---------------------------------------------------------------------- | -------------------------------------------- |
| 1. Explore           | Click freely, as guests do, then answer two questions                  | Both questions                               |
| 2. Spot the mistake  | Watch a solution play with one wrong step                              | The step, and what went wrong                |
| 3. Avoid the mistake | Choose moves, some of them wrong. Each shows where it leads            | Finishing. Each wrong choice counts as a try |
| 4. Shortest path     | Look for the fewest moves. About one time in three, an option is wrong | Finishing. Extra moves are marked            |

How Many Answers? has two of them, Spot the mistake and Avoid the mistake. Its guest version is already the exploring.

**Spot the mistake is ready to reuse.** `SpotSteps` in `src/components/practice/` plays the steps, takes the answer and marks it. An activity gives it the steps, the wrong one and the reasons to choose from. `src/visualizations/how-many-answers/SpotGame.tsx` is a short example. When making the problems:

- make exactly one step wrong, and make sure it changes the final answer. **A proof is the exception:** what it proves is true either way, so the wrong step must be one that doesn't follow from the steps before it
- offer only one reason that's true, even arguably
- share out where the mistake comes, so "it's always the first step" can't score well

Two options for longer steps: `keepScene` leaves the picture up while students say what went wrong, and `stepMs` gives them longer to read each step.

**Green and red are only for the student's answer,** here and everywhere else. A step's color says something about the step: the mistake gets a buttercream flag once it's found, and a step that's been ruled out goes quiet, with a gray tick. A green step would say that a bad step is right.

**Say why the mistake is a mistake.** Give each reason a plain name and an `about` that says what it means, `notThis` for a student who chose the wrong one, and `explain` for the end: why the step is wrong, then what would fix it. Are You Sure? names seven kinds in `flaws.ts`: only examples, jumps to "never", goes in a circle, uses something false, true but not enough, skips a step, and gets the math wrong. In a proof, a bad step must still say what the right step says, with only its reason changed. If it says something else, the steps after it are missing what they need, and more than one is wrong.

### Proofs

Are You Sure? has two modes, Build the proof and Spot the mistake. Any activity can use the same parts:

| Where                    | What                                                                                                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/core/proofs/`       | Steps that list what they need, the order checker, and tests that no proof goes in circles. It knows nothing about geometry                                           |
| `src/components/proofs/` | `ProofBuilder`: click or drag cards into order, and swap them. A finger drags by the grip, so the page can still scroll. It can also ask for a reason under each step |

Every logical order is right, not only the one written down. Proof, step and flaw ids are in share links and stored homework, so never rename one.

Its geometry is in its own folder. `facts.ts` lists what proofs may use, in the order it's proved, and `drawings.ts` has the figures. In `geoProofs.ts`, letters go in brackets, such as `[a] = [b]`, so a problem can change them and the figure can light up what a step is about. Tests measure every figure to check that each step is true in it, and that a card that says something false really is false.

| Level               | What changes                                                                  |
| ------------------- | ----------------------------------------------------------------------------- |
| 3. Lines and angles | Each step shows its reason                                                    |
| 4. Triangles        | One card doesn't belong: it's false, it assumes the goal, or it only measures |
| 5. Four sides       | One card is false, and students choose the reasons                            |

### Surprisingly fast

`quick` gives the seconds below which a first answer is surprisingly fast. The teacher sees one of two flags, and points never change:

| Flag                 | When                                                                                                                                               |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Very fast, all right | The set is finished, at least 80% of answers were fast, and all were right the first time                                                          |
| Rushing              | At least 3 problems done, at least half of them fast, and fewer than two thirds right the first time. Guessing between two choices gets about half |

The rules are in `paceFlag` (`src/core/homework.ts`). **The seconds are estimates, not measurements.** Check them against real students' times, and go low when unsure: a strong student shouldn't look suspicious.

### Right, the long way

A right answer that took clearly more steps than it needed is **right**, with `longWay: true` beside it. It never counts as a mistake. It says the student is still working toward mastering the skill, and it clears if they go back and find a shorter way.

| Activity                | Marked when                                                                                                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shortest path           | Any extra move                                                                                                                                                                  |
| The other solving modes | 3 or more extra moves (`LONG_WAY` in `core/solving/practice.ts`), not counting swapping the sides. The usual methods take up to two extra, such as distributing before dividing |
| Fractions Explorer      | Any extra move, because these take so few                                                                                                                                       |

An activity with paths of different lengths should set it in `check`, and give a `long` example. The tests check that ordinary good answers are almost never marked.

Inequalities add to the four modes:

- **A graph** in Explore and Avoid the mistake: click where the solutions start or stop, choose an open or filled circle, and shade. It's asked only when that number is whole.
- **Stories**, the last level: choose the inequality that fits before solving. Spot the mistake shows the story with the solution.

Option titles in Avoid the mistake and Shortest path have the colors Explore uses for each kind of move. A wrong option has the color of the move it looks like, so color never gives it away.

### Another solving activity

Both share their code, so a third (systems, say) needs little of its own:

| Where                           | What                                                                    |
| ------------------------------- | ----------------------------------------------------------------------- |
| `src/core/solving/`             | The four modes: wrong steps, questions, the checker (`solvingPractice`) |
| `src/components/solving/`       | The page (`SolverActivity`), for guests and practice                    |
| `src/visualizations/solving-…/` | Only what differs: puzzles, levels and stories                          |

To add a common mistake: name it in `core/solving/mistakes.ts` and make it happen in `slips.ts`. Every mode then uses it.

The response can be the student's work instead of an answer. The solving activities send the moves, and the checker plays them again to see where they end.

## What is checked for you

These cover every activity with a `practice.ts`, including new ones.

| Test                                  | Checks                                                                                                                                                |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/core/practice/contract*.test.ts` | 1,000 seeds per level, in every mode: no repeats in a set, solvable, right difficulty, wrong answers recognized, junk refused, same result every time |
| `scripts/check-boundaries.mjs`        | Nothing it imports, however far away, needs a page or a package                                                                                       |
| `scripts/practice-list.test.ts`       | The server's list is up to date                                                                                                                       |
| `e2e/sections.spec.ts`                | Every one is on the Practice page, and a guest can finish a set without anything being sent                                                           |
| `e2e/practice.spec.ts`                | Every mode and level opens at Chromebook and phone size without errors                                                                                |

`e2e/guest.spec.ts` covers every activity, with practice or without.

## Limits

- The problem maker is part of the page, so a determined student could work out answers with developer tools. That's fine for classwork. **Don't use practice sets for high-stakes tests.**
- Fractions Explorer does most of the arithmetic, so it mainly shows whether a student chooses the right steps.
- In both solving activities, Explore always reaches the right answer, so only its questions show understanding. Three choices can be guessed, so look at several problems before deciding.
- Avoid the mistake shows where every option leads. It tests whether students notice a wrong step, not whether they can work one out on paper.
- Solving Inequalities doesn't cover compound inequalities, such as −2 < x ≤ 5, or absolute value.
- How Many Answers? does the arithmetic, so practice only shows whether a student knows what to do next. A sign that isn't ready yet, such as the × in 2 × (3 + 4), doesn't count as a mistake.
- In its Spot the mistake, the first two levels each have only one kind of mistake, so finding the step shows more there than naming the reason.
- Flip Quest questions have three choices, so some right answers are guesses.
- In Odd Sum Out, the answers at levels 1 and 2 are always the largest and the second largest in their groups, which a student may notice. They still have to find the two numbers that make each one. From level 3 on, the size of the answer varies.
- In Signs Wanted, four circles leave only two places for the = signs, on one diagonal or the other. With + and − that makes 8 ways to fill them, so a student could try them all. Look at the first answers.
- In Crossed Facts, the numbers to choose from include the right ones, so a student could try them instead of working out the third number. Look at the first answers. No puzzle uses numbers where one is double another, such as 2, 4 and 6: 4 − 2 = 2 would be true too, without being one of the four facts.
- In Are You Sure?, level 1 works out "always" and "never" from the numbers it offers, which always include one that breaks the claim if there is one. A student who tries all eight can be sure of the verdict, but still has to choose the reason.
- Its levels 2 to 5 have seven proofs each. A second set of six has mostly the same ones, with other numbers, letters, figures, card orders or mistakes, so students could start to remember them.
- In Can It Be Done?, half the puzzles at levels 1 and 3 can't be done, so "it can't be done" can be a lucky guess. Choosing the reason shows more. The color or the total is always what stops it: a puzzle that fails for another reason is never used, because students couldn't be expected to find it.
- Its level 2 offers six numbers. The unluckiest grab, sent with the number, shows whether it was a guess.
- In No Numbers Allowed, a right construction is one that still works when the given points move, so any method counts and a point placed by eye never does. Its wrong constructions are named by the one change that would make them right. When no single change would do that, and nothing was placed by eye, the teacher sees only that it wasn't the point asked for.
- Its Spot the mistake uses two of the six tasks. The others are too short to hide a step in, or have mistakes that could be put right in more than one way.
- In Knight Errands, a student who finds the route by trying everything looks the same as one who worked backward. At its last level, one puzzle in three can't be done, so saying so can be a lucky guess.

## Sets to build next

In this order. Each level changes the numbers, and each mode changes how much help the page gives.

| Activity           | Levels                                                                                  | Modes, most help first                            |
| ------------------ | --------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Tile Rectangles    | Shared sides, one big square, bigger rectangles, will it work?, two big squares         | Build it, Without tiles, Spot the mistake         |
| Ways Back          | Back to 0, back to 0 in pieces, back to 1, back to 1 with any fraction, which way back? | Choose the move, Build the move, Spot the mistake |
| How Do You See It? | A start and a step, several sides, rectangles, rectangles with extras                   | Read the groups, Circle it, Spot the mistake      |

- **Ways Back:** questions about 1 must say "multiply". Adding 1/3 to 2/3 also lands on 1, so it can't be a wrong answer.
- **How Do You See It?** needs a pattern maker first, and at least two groups in figures 3 and 4. Otherwise one big circle would finish every problem.
- **No set of its own:** Why Does the Sign Flip? will send students to Flip Quest's. Linear Transformations and the Function & Tangent Explorer wait for later courses.

The levels, modes and standards still need the teacher's yes.
