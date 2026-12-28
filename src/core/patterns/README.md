# core/patterns: growing dot patterns

Pure logic for patterns of dots that grow from figure to figure (no React, no DOM). A student circles groups of dots, and
this code turns the circles into a rule in the figure number n. The UI pieces live in `src/components/dots/`.
The first module that uses both is `visual-patterns`.

## The big idea: the grouping is the rule

A `Bubble` is one circled group in one figure. Bubbles with the same `kind` (a color) in different figures are the same
kind of group. For each kind, figure n has some **count** of groups, each with the same **size**. The student's rule is
count × size, added up over the kinds.

There is no "right" grouping. Anything that passes the checks below gives a true rule, including one big group.

## The fitting rule

For each kind, `analyzeGrouping`:

1. Fits count and size separately, exactly (fractions, never decimals), using **only the figures where the kind appears**.
   The degree is at most `min(2, points - 2)`, so at least one figure always confirms the fit.
2. Checks that count × size is the number of dots of that kind in **every** figure, including those where the kind is missing.
   "3 groups of n - 1" has no groups in figure 1, and 3 × 0 = 0, so it passes.

A kind has to appear in at least 3 figures. Problems with the circles themselves (dots left out, dots in two groups, uneven
groups) are reported first. Problems with how they grow are only reported once those are fixed.

Four figures can't settle everything: two groupings could match in figures 1 to 4 and differ later. This takes an unusual
pattern, but compare `total` with `P.equal` before you say two groupings agree.

## API (everything from `core/patterns`)

| Name                                                                            | What it does                                                                                       |
| ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `F`                                                                             | Exact fractions: `make`, `add`, `mul`, `eq`, `toTex`. The same ones as `core/algebra`              |
| `P`                                                                             | Polynomials in n: `poly(1, 3)` is 3n+1. `add`, `mul`, `equal`, `evaluate`, `toTex`, `fit`          |
| `P.evaluateBig`                                                                 | `evaluate` with big integers, exact for any n                                                      |
| `P.fit(points, maxDeg)`                                                         | The polynomial of degree ≤ maxDeg through **all** the points, or null                              |
| `Dot`, `Figure`, `dot`, `line`, `keyOf`, `sameDot`, `hasDuplicates`, `boundsOf` | Dots on a grid. Columns go right, rows go **down**                                                 |
| `neighborOf(figure, dot, direction)`                                            | Where an arrow key goes                                                                            |
| `linksOf(dots)`                                                                 | The lines that make a group look like one blob                                                     |
| `analyzeGrouping(figures, bubbles, kindOrder)`                                  | `{ok: true, kinds, total}` or `{ok: false, issues}`                                                |
| `issueMessage(issue, kindName)`                                                 | A gentle message that gives nothing away                                                           |
| `exprTex(kinds)`, `exprParts(kinds)`                                            | `"4 + 3(n-1)"`, or one string per kind so you can color them                                       |
| `words(kinds)`, `wordParts(kinds)`                                              | `"4 dots + 3 groups of (n − 1) dots"`                                                              |
| `explainEquivalence(a, b)`                                                      | TeX lines for each side: as grouped, multiplied out, combined. Lines that would repeat are skipped |
| `hasProductWithSum(kinds)`                                                      | Whether there is anything to multiply out                                                          |
| `PATTERNS`, `KIND_IDS`, `FIGURE_NUMBERS`                                        | The built-in patterns, kind ids `k1` to `k5`, and figure numbers 1 to 4                            |
| `encodePattern(figures)`, `decodePattern(text)`, `findProblem(figures)`         | Hand-made patterns as text: 4 figures split by a bar, two digits (column, row) per dot             |
| `inferTruth(figures)`, `differenceRows(counts)`                                 | The rule behind the counts (constant, linear or quadratic) or null, and the rows of differences    |
| `neverRunsOut(poly, last)`                                                      | False for a shrinking pattern that would go below zero dots                                        |

## Add a new pattern

1. In `patterns.ts`, write a `Pattern`:

   ```ts
   const STEPS: Pattern = {
     id: "steps",
     title: "Steps",
     figure: (n) => range(n).flatMap((row) => line(0, row, 1, 0, row + 1)),
     truth: [F.make(0), F.make(1, 2), F.make(1, 2)], // n²/2 + n/2, constant first
     exampleViews: [view("...", (n) => [[/* groups of kind 1 */], [/* groups of kind 2 */]])],
   };
   ```

   `name` in a view must be exactly what `exprTex` gives. It gives the rule away, so never show it to students.
   Rows that grow (1, 2, 3, ...) can't share a color, because groups of one kind must be the same size within a figure.

2. Add it to `PATTERNS`, and add its views to the table in `patterns.test.ts`. The tests check for overlapping dots, that
   every view gives the same total as `truth`, and that the arrow keys reach every dot.
3. In `visual-patterns`, add the id to the `pattern` param and a title to `strings.params.patterns`.

## The UI: `src/components/dots/`

- `DotFigure`: one figure with its groups. Pass `tools` to make dots selectable (tap, lasso, keyboard); leave it out for a picture.
- `DotGrid`: a grid to draw dots on, by click, drag or keyboard.
- `usePainter(figures)`: the state behind the circling tools: selection, active color, circle, delete, undo, redo, clear, load.
  Selections in several figures are circled at once, as one group per figure. Circling the same dots again recolors them.
- `KIND_COLORS`, `hexOf(kind)`: the color of each kind. `FIGURE_PAD`: the room `DotFigure` leaves around its dots.

## Next

A pattern maker: patterns from a seed, varying arms, rings, rectangles and extra dots, with at most 40 dots a figure. A [practice set](../../../docs/PRACTICE.md#sets-to-build-next) for How Do You See It? needs it, because only the patterns in `PATTERNS` exist today.
