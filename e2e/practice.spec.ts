import { expect, test, type Page } from "@playwright/test";
import lz from "lz-string";
import { PRACTICE_SITE } from "../playwright.config";
import { practiceIds } from "../scripts/practice-list.mjs";
import { solve as solveFacts, writePuzzle as writeFacts } from "../src/visualizations/crossed-facts/logic";
import areYouSure from "../src/visualizations/are-you-sure/practice";
import { ORDERS, verdictOf, WORKS } from "../src/visualizations/are-you-sure/practice.examples";
import { ARGUMENTS, ODDS_WALK, SORTS, TRIANGLE_WALK } from "../src/visualizations/are-you-sure/strings";
import { dotProofOf } from "../src/visualizations/are-you-sure/dotProofs";
import { flawIn, writeProblem, type ProofProblem } from "../src/visualizations/are-you-sure/practice";
import { FLAWS } from "../src/visualizations/are-you-sure/flaws";
import { explain } from "../src/visualizations/are-you-sure/explain";
import { factSays } from "../src/visualizations/are-you-sure/facts";
import { solveProof } from "../src/visualizations/are-you-sure/geoExamples";
import { geoProofOf } from "../src/visualizations/are-you-sure/geoProofs";
import { claimOf, show, verdictFrom } from "../src/visualizations/are-you-sure/claims";
import facts from "../src/visualizations/crossed-facts/practice";
import { WALK as FACTS_WALK } from "../src/visualizations/crossed-facts/strings";
import order, { mistakeIn, REASONS, stepsOf, type Reason } from "../src/visualizations/how-many-answers/practice";
import { explore, isMove, writePuzzle } from "../src/visualizations/knight-errands/logic";
import errands from "../src/visualizations/knight-errands/practice";
import { WALK } from "../src/visualizations/knight-errands/strings";
import { lastGroup, solve, writePuzzle as writeSums } from "../src/visualizations/odd-sum-out/logic";
import sums from "../src/visualizations/odd-sum-out/practice";
import { WALK as SUM_WALK } from "../src/visualizations/odd-sum-out/strings";
import { solve as solveSigns, writePuzzle as writeSigns } from "../src/visualizations/signs-wanted/logic";
import signsWanted from "../src/visualizations/signs-wanted/practice";
import { WALK as SIGNS_WALK } from "../src/visualizations/signs-wanted/strings";
import { SIGNS } from "../src/visualizations/signs-wanted/write";
import equations from "../src/visualizations/solving-equations/practice";
import inequalities from "../src/visualizations/solving-inequalities/practice";
import { WRONG_STEPS, type Mode, type SolvingProblem } from "../src/core/solving";
import { watch } from "./watch";

/** Practice sets, on the development-only page. Every activity with a practice.ts is opened by itself. */
const open = async (page: Page, id: string, level: number, count = 6, more = "seed=1") => {
  await page.goto(`${PRACTICE_SITE}/#/dev/practice/${id}?level=${level}&count=${count}&${more}`);
  // The first visit can be slow while the development server gets ready.
  await expect(page.locator(".set-player")).toBeVisible({ timeout: 20_000 });
};
const verdict = (page: Page) => page.locator(".set-verdict");

for (const id of practiceIds())
  for (const [name, viewport] of [
    ["a Chromebook", { width: 1366, height: 768 }],
    ["a phone", { width: 390, height: 844 }],
  ] as const)
    test(`${id} shows a problem from every level on ${name}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      const seen = watch(page);
      await open(page, id, 1);
      const choices = async (name: string) => {
        const list = page.getByLabel(name, { exact: true });
        if (!(await list.count())) return [];
        const all = await list.locator("option").evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value));
        return all.map((value) => ({ name: `${name} ${value}`, choose: () => list.selectOption(value) }));
      };
      const modes = await choices("Mode");
      for (const mode of modes.length ? modes : [null]) {
        await mode?.choose();
        for (const level of await choices("Level")) {
          await level.choose();
          await expect(page.getByText("Problem 1 of 6")).toBeVisible();
          const box = (await page.locator(".set-body").boundingBox())!;
          expect(box.height).toBeGreaterThan(250);
          const spill = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
          expect(spill, `${mode?.name ?? ""} ${level.name} is too wide`).toBeLessThanOrEqual(0);
        }
      }
      expect(seen.errors).toEqual([]);
      expect(seen.requests.filter((r) => /\/(api|auth)\//.test(r))).toEqual([]);
    });

test("Flip Quest takes one answer, and keeps the result back until the line has moved", async ({ page }) => {
  await open(page, "flip-quest", 1, 2);
  for (const button of ["Next problem", "Finish"]) {
    await page.getByRole("button", { name: "Becomes =" }).click(); // never right on level 1
    await expect(verdict(page)).toBeEmpty();
    await expect(verdict(page)).toHaveText("Not this time.");
    await expect(page.getByRole("button", { name: "Reverses" })).toBeDisabled();
    await expect(page.getByRole("button", { name: button })).toBeFocused();
    await page.keyboard.press("Enter");
  }
  await expect(page.getByText("0 of 2 right first time.")).toBeVisible();
  await page.getByRole("button", { name: "New practice set" }).click();
  await expect(page.getByText("Problem 1 of 2")).toBeVisible();
});

test("Fractions Explorer counts a refused move as a try, and a finished path as right", async ({ page }) => {
  await open(page, "fractions-explorer", 5, 1); // different-size pieces
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByRole("button", { name: /^(Take away|Add the pieces)$/ }).click();
  await expect(verdict(page)).toHaveText(/^Not yet/);
  // Follow the hints to the end.
  const finish = page.getByRole("button", { name: "Finish" });
  while (!(await finish.isVisible())) {
    const hint = page.getByRole("button", { name: "Hint" });
    await expect(hint.or(finish)).toBeEnabled({ timeout: 10_000 });
    if (await finish.isVisible()) break;
    if (!(await hint.isVisible())) continue;
    await hint.click();
    const text = (await page.locator(".fx-hint").textContent())!;
    const rows = page.locator(".fx-move-row");
    if (/match now|are all/.test(text))
      await page.getByRole("button", { name: /^(Take away|Add the pieces)$/ }).click();
    else {
      const amount = /(?:into|in) (\d+)s?[.:]/.exec(text)![1];
      const fraction = await page.locator(".fx-hint .katex").first().textContent();
      const row = rows.filter({ has: page.locator(".fx-move-frac", { hasText: fraction! }) }).first();
      await row.getByRole("button", { name: /split/.test(text) ? amount : `${amount}s`, exact: true }).click();
    }
    await expect(hint.or(finish)).toBeEnabled({ timeout: 10_000 });
  }
  await expect(verdict(page)).toHaveText("Correct!");
  await finish.click();
  await expect(page.getByText("0 of 1 right first time, 1 more with another try or a hint.")).toBeVisible();
});

/** Opens one equation like 4x = 12 (or any that fits), and says what the problem is. */
async function openEquation(
  page: Page,
  mode: Mode,
  level = 1,
  fits = (p: SolvingProblem) => /^[2-9]x = /.test(p.equation),
) {
  for (let seed = 1; ; seed++) {
    const [problem] = equations.generate({ seed, mode, level, count: 1 });
    if (!fits(problem)) continue;
    await open(page, "solving-equations", level, 1, `mode=${mode}&seed=${seed}`);
    return problem;
  }
}
const option = (page: Page, name: RegExp) => page.locator(".eqv-option").filter({ hasText: name });
const teacherSees = async (page: Page, ...rows: RegExp[]) => {
  await page.getByText(/What the teacher would see/).click();
  await expect(page.locator(".lab-log tbody tr")).toHaveText(rows);
};

test("Explore solves by clicking, then asks questions until they're right", async ({ page }) => {
  const { questions } = await openEquation(page, "explore");
  await page.locator(".eqv-main [role=button]").first().click();
  await option(page, /Divide both sides by/).click();
  const ask = page.locator(".eqv-ask");
  await expect(ask).toContainText("Question 1 of 2", { timeout: 10_000 });
  await expect(verdict(page)).toBeEmpty();
  const [first, second] = questions!.map((q) => ({
    right: q.choices.findIndex((c) => !c.mistake),
    wrong: q.choices.findIndex((c) => c.mistake),
  }));
  const choices = ask.getByRole("button");
  // A wrong answer is marked, and asked again. A right one is marked, then the next question comes.
  await choices.nth(first.wrong).click();
  await expect(choices.nth(first.wrong)).toHaveClass("wrong");
  await expect(ask.getByRole("status")).toHaveText(/^Not quite\./);
  await expect(choices.nth(first.wrong)).toBeDisabled();
  await expect(ask).toContainText("Question 1 of 2");
  await choices.nth(first.right).click();
  await expect(choices.nth(first.right)).toHaveClass("right");
  await expect(ask.getByRole("status")).toHaveText("Right!");
  await expect(ask).toContainText("Question 2 of 2");
  await expect(ask.getByRole("status")).toBeEmpty();
  await choices.nth(second.wrong).click();
  await expect(ask).toContainText("Question 2 of 2");
  await expect(choices.nth(second.wrong)).toBeDisabled();
  await choices.nth(second.right).click();
  await expect(choices.nth(second.right)).toHaveClass("right");
  await expect(verdict(page)).toBeEmpty(); // not until the last one has been celebrated
  await expect(verdict(page)).toHaveText("Correct!");
  await teacherSees(
    page,
    /Wrong.*in 1 move\. 0 of 2 questions right/,
    /Wrong.*in 1 move\. 1 of 2 questions right/,
    /Right.*2 of 2 questions right/,
  );
});

test("Spot the mistake plays by itself, then wants the right step and the right reason", async ({ page }) => {
  const problem = await openEquation(page, "spot", 2, () => true);
  const at = problem.steps!.findIndex((s) => s.do === "slip");
  const reason = (problem.steps![at] as { key: string }).key.split(":")[0] as keyof typeof WRONG_STEPS;
  const steps = page.locator(".eqv-spot li button");
  await expect(steps.first()).toBeVisible({ timeout: 5_000 }); // nobody clicked
  await expect(steps.first()).toBeDisabled();
  await page.getByRole("button", { name: "Skip to the end" }).click();
  await expect(steps).toHaveCount(problem.steps!.length);
  const say = (r: keyof typeof WRONG_STEPS) =>
    page.getByRole("button", { name: WRONG_STEPS[r].name, exact: true }).click();
  const other = at === 0 ? 1 : 0;
  await steps.nth(other).click();
  await say(reason);
  await expect(verdict(page)).toHaveText(/^Not yet\. That step is fine/);
  await expect(steps.nth(other)).toHaveClass(/fine/);
  await expect(page.locator(".eqv-ask")).toHaveCount(0); // once it's been marked
  await expect(steps.nth(other)).toBeDisabled();
  await steps.nth(at).click();
  await say(problem.reasons!.find((r) => r !== reason)!);
  await expect(verdict(page)).toHaveText(/^Not yet\. You found the right step/);
  await expect(steps.nth(at)).toHaveClass(/found/);
  await expect(page.getByText(`You found it: step ${at + 1}.`)).toBeVisible();
  await expect(page.locator(".eqv-choices .wrong")).toBeDisabled(); // ready for another try
  await say(reason);
  await expect(page.locator(".eqv-choices .right")).toBeVisible();
  await expect(verdict(page)).toHaveText("Correct!");
  await teacherSees(page, /Picked a correct step/, /Found the wrong step, but not/, /Right/);
});

test("Avoid the mistake counts a wrong option, then lets you go on", async ({ page }) => {
  await openEquation(page, "avoid");
  await page.locator(".eqv-main [role=button]").first().click();
  const wrong = option(page, /Divide the (left|right) side by/);
  await wrong.click();
  await expect(verdict(page)).toHaveText("Not yet. Did the same thing happen to both sides?");
  await expect(wrong).toHaveClass(/wrong/);
  await expect(wrong).toBeDisabled();
  await option(page, /Divide both sides by/).click();
  await expect(option(page, /Divide both sides by/)).toHaveClass(/right/);
  await expect(verdict(page)).toHaveText("Correct!", { timeout: 10_000 });
  await teacherSees(page, /Wrong.*Did an operation to only one side/, /Right.*in 1 move/);
});

test("Shortest path counts a long way as right, and lets you find a shorter one", async ({ page }) => {
  await openEquation(page, "shortest");
  await expect(page.getByText("Goal: solve it in 1 move, the fewest possible")).toBeVisible();
  const divide = async () => {
    await page
      .locator(".eqv-main .eqv-token[role=button], .eqv-main [role=button]")
      .filter({ hasText: "x" })
      .first()
      .click();
    await option(page, /Divide both sides by/).click();
  };
  await option(page, /Swap the two sides/).click();
  await expect(page.locator(".eqv-step")).toHaveCount(2, { timeout: 10_000 });
  await divide();
  await expect(verdict(page)).toHaveText("Correct! There's a shorter way, too.", { timeout: 10_000 });
  await expect(page.locator(".set-dots i")).toHaveClass(/first long/);
  await expect(page.getByRole("button", { name: "Finish" })).toBeVisible();
  // Afterwards, not before, each move is marked as helping or extra.
  await expect(page.locator(".eqv-review li")).toHaveClass(["extra", "right"]);
  await page.getByRole("button", { name: "Restart" }).click();
  await divide();
  await expect(verdict(page)).toHaveText("Correct!", { timeout: 10_000 });
  await expect(page.locator(".eqv-review li")).toHaveClass(["right"]);
  await expect(page.locator(".set-dots i")).not.toHaveClass(/long/);
  await teacherSees(page, /Right, the long way.*in 2 moves\. The fewest is 1/, /in 1 move\. The fewest is 1/);
});

/** Opens one inequality that fits, and says what the problem is. */
async function openInequality(page: Page, mode: Mode, level: number, fits: (p: SolvingProblem) => boolean) {
  for (let seed = 1; ; seed++) {
    const [problem] = inequalities.generate({ seed, mode, level, count: 1 });
    if (!fits(problem)) continue;
    await open(page, "solving-inequalities", level, 1, `mode=${mode}&seed=${seed}`);
    return problem;
  }
}

test("Solving Inequalities marks keeping the sign as a mistake, then wants a graph", async ({ page }) => {
  const { equation } = await openInequality(page, "avoid", 2, (p) => /^-[2-9]x < /.test(p.equation)); // -3x < 12
  const [by, right] = equation.match(/-?\d+/g)!.map(Number);
  await page.locator(".eqv-main [role=button]").first().click();
  const divide = option(page, /Divide both sides by/);
  await divide.filter({ hasText: "<" }).first().click();
  await expect(verdict(page)).toHaveText(/^Not yet\. You multiplied or divided by a negative/);
  await expect(divide.filter({ hasText: "<" }).first()).toBeDisabled(); // once it's been marked
  await divide.filter({ hasText: ">" }).first().click();
  const number = (n: number) => page.getByRole("button", { name: `End at ${n}`, exact: true });
  await expect(number(right / by)).toBeVisible({ timeout: 10_000 });
  const check = page.getByRole("button", { name: "Check my graph" });
  await expect(check).toBeDisabled();
  await check.click({ force: true });
  await expect(page.locator(".why-note")).toHaveText(/^First click a number on the line/);
  await number(right / by).click();
  await page.getByRole("button", { name: "● Filled" }).click();
  await page.getByRole("button", { name: "Shade right" }).click();
  await check.click();
  await expect(check).toHaveClass(/wrong/);
  await expect(verdict(page)).toHaveText(/^Not yet\. Is the boundary number itself a solution\?/);
  await expect(check).not.toHaveClass(/wrong/);
  await page.getByRole("button", { name: "○ Open" }).click();
  await check.click();
  await expect(check).toHaveClass(/right/);
  await expect(verdict(page)).toHaveText("Correct!");
  await teacherSees(page, /Didn't reverse the sign/, /Mixed up open and closed circles/, /Right.*x > /);
});

test("A story starts by choosing its inequality, and ends with what the answer means", async ({ page }) => {
  const problem = await openInequality(page, "explore", 8, (p) => /^\d+ \+ \dx/.test(p.equation) && !p.graph);
  const choices = page.locator(".eqv-choices button");
  const right = problem.setup!.choices.findIndex((c) => !c.mistake);
  await expect(page.getByText(problem.story!)).toBeVisible();
  await expect(page.locator(".eqv-main [role=button]")).toHaveCount(0);
  await choices.nth(right === 0 ? 1 : 0).click();
  await expect(choices.nth(right === 0 ? 1 : 0)).toHaveClass("wrong");
  await expect(verdict(page)).toHaveText(/^Not yet/);
  await expect(choices.nth(right === 0 ? 1 : 0)).toBeDisabled(); // once it's been marked
  await choices.nth(right).click();
  const term = page.locator(".eqv-main [role=button]");
  await term.first().click({ timeout: 10_000 });
  await option(page, /Subtract .* from both sides/).click();
  await expect(page.locator(".eqv-step")).toHaveCount(2, { timeout: 10_000 });
  await option(page, /Combine like terms/).click();
  await expect(page.locator(".eqv-step")).toHaveCount(3, { timeout: 10_000 });
  await term.filter({ hasText: "x" }).click();
  await option(page, /(Divide|Multiply) both sides by/).click();
  for (const [i, q] of problem.questions!.entries()) {
    await expect(page.locator(".eqv-ask")).toContainText(`Question ${i + 1} of 2`, { timeout: 10_000 });
    await choices.nth(q.choices.findIndex((c) => !c.mistake)).click();
  }
  await expect(verdict(page)).toHaveText("Correct!");
  await teacherSees(page, /Wrong.*for the story/, /Right.*2 of 2 questions right/);
});

test("option titles are colored by kind in Avoid the mistake, as the tags are in Explore", async ({ page }) => {
  await openEquation(page, "avoid");
  const color = (l: ReturnType<typeof option>) => l.first().evaluate((e) => getComputedStyle(e).color);
  const titles = page.locator(".eqv-offer-title");
  const swap = await color(titles.filter({ hasText: "Swap the two sides" }));
  await page.locator(".eqv-main [role=button]").first().click();
  const real = await color(titles.filter({ hasText: "Divide both sides by" }));
  expect(real).not.toBe(swap);
  // A wrong option has the color of the move it looks like.
  expect(await color(titles.filter({ hasText: /Divide the (left|right) side/ }))).toBe(real);
});

/** Taps the signs in turn, by what's on them. */
const tapSigns = async (page: Page, ...signs: string[]) => {
  for (const s of signs) await page.locator(".hma-sign").getByText(s, { exact: true }).click();
};

test("How Many Answers? collects every answer before saying which one people agreed on", async ({ page }) => {
  const seen = watch(page);
  await page.goto(`${PRACTICE_SITE}/#/v/how-many-answers`);
  const said = page.locator(".hma-said");
  const all = page.getByRole("button", { name: "I think that's all of them" });
  await expect(all).toBeDisabled({ timeout: 20_000 });
  for (const [order, words] of [
    ["+×−", "19. That's a new answer!"],
    ["×+−", "13. That's a new answer!"],
    ["×−+", "13 again, but you got there a different way."],
    ["−×+", "11. That's a new answer!"],
  ]) {
    await tapSigns(page, ...order);
    await expect(said).toHaveText(words);
    await page.getByRole("button", { name: "Try another order" }).click();
  }
  await all.click();
  await expect(said).toHaveText("There's at least one more answer to find.");
  await expect(page.getByRole("button", { name: "So which one is right?" })).toHaveCount(0);
  await tapSigns(page, "+", "−", "×");
  await expect(page.getByText(/that's all 4/)).toHaveCount(0); // they have to say so again
  await all.click();
  await expect(page.getByText(/that's all 4/)).toBeVisible();
  await page.getByRole("button", { name: "So which one is right?" }).click();
  await expect(page.getByText("With that agreement, 2 + 3 × 4 − 1 means 13.")).toBeInViewport();
  await page.getByRole("button", { name: "Puzzle 3" }).click();
  await expect(page.getByText("Nothing yet.")).toBeVisible();
  await page.getByRole("button", { name: "Make one" }).click();
  await page.getByRole("button", { name: "Number 1: more" }).click();
  await page.getByRole("button", { name: /^Sign 2/ }).click();
  await page.getByRole("button", { name: "Play it" }).click();
  await expect(page.getByRole("group", { name: "2 + 2 − 3 + 4", exact: true })).toBeVisible();
  expect(seen.errors).toEqual([]);
});

test("How Many Answers? practice counts a sign tapped too early, and takes any order that means the same", async ({
  page,
}) => {
  const right = (seed: number) => order.generate({ seed, mode: "avoid", level: 1, count: 1 })[0].text;
  let seed = 1;
  while (!/^\d+ × \d+ \+ \d+ × \d+$/.test(right(seed))) seed++;
  await open(page, "how-many-answers", 1, 1, `mode=avoid&seed=${seed}`);
  await tapSigns(page, "+");
  await expect(verdict(page)).toHaveText("Not yet. One of those numbers belongs to a × or ÷ first.");
  await expect(page.getByRole("group", { name: right(seed), exact: true })).toBeVisible(); // nothing moved
  await page.locator(".hma-sign").last().click();
  await page.locator(".hma-sign").first().click();
  await tapSigns(page, "+");
  await expect(verdict(page)).toHaveText("Correct!");
  await teacherSees(page, /Wrong.*before multiplying/, /Right/);
});

test("How Many Answers? plays a worked solution, then wants the step that came too early and why", async ({ page }) => {
  const [problem] = order.generate({ seed: 4, mode: "spot", level: 1, count: 1 });
  const { step, reason } = mistakeIn(problem);
  await open(page, "how-many-answers", 1, 1, "mode=spot&seed=4");
  await page.getByRole("button", { name: "Skip to the end" }).click();
  const steps = page.locator(".eqv-spot li button");
  await expect(steps).toHaveCount(stepsOf(problem.text, problem.taps!).length);
  const say = (r: Reason) => page.getByRole("button", { name: REASONS[r], exact: true }).click();
  const other = step === 0 ? 1 : 0;
  await steps.nth(other).click();
  await say(reason);
  await expect(verdict(page)).toHaveText(/^Not yet\. That step is fine/);
  await expect(steps.nth(other)).toBeDisabled();
  await steps.nth(step).click();
  await say(problem.reasons!.find((r) => r !== reason)!);
  await expect(verdict(page)).toHaveText(/^Not yet\. You found the right step/);
  await expect(page.locator(".eqv-choices .wrong")).toBeDisabled(); // ready for another try
  await say(reason);
  await expect(verdict(page)).toHaveText("Correct!");
  await teacherSees(page, /Picked a correct step/, /Found the wrong step, but not/, /Right/);
});

test("How Many Answers? can be scrolled to its top on a sideways phone, with steps big enough to tap", async ({
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await open(page, "how-many-answers", 6, 1, "mode=avoid&seed=75");
  await tapSigns(page, "2"); // the work so far makes it taller
  const cut = await page.locator(".hma-root").evaluate((root) => {
    root.scrollTop = 0;
    return root.getBoundingClientRect().top - root.querySelector(".hma-question")!.getBoundingClientRect().top;
  });
  expect(cut).toBeLessThanOrEqual(0);
  await open(page, "how-many-answers", 6, 1, "mode=spot&seed=75");
  await page.getByRole("button", { name: "Skip to the end" }).click();
  for (const b of await page.locator(".eqv-spot button").all())
    expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(39.5);
});

/** Clicks circles by their place on the board. */
const land = async (page: Page, size: number, squares: readonly number[]) => {
  for (const s of squares)
    await page.getByRole("button", { name: `row ${Math.floor(s / size) + 1}, column ${(s % size) + 1},` }).click();
};

test("Knight Errands refuses a step that isn't a knight's move, and marks nothing until the route is sent", async ({
  page,
}) => {
  const [puzzle] = errands.generate({ seed: 1, level: 3, count: 1 });
  const [route] = explore(puzzle).routes;
  await open(page, "knight-errands", 3, 1);
  const send = page.getByRole("button", { name: "Check my route" });
  await expect(send).toBeDisabled();
  const refusal = page.getByText("The knight can't get there in one move.");
  // Every circle that isn't a knight's move away, from the start and then from the first circle.
  for (const from of [puzzle.knight, route[0]]) {
    const far = puzzle.circles.filter((c) => c !== from && !isMove(puzzle.size, from, c));
    for (const c of far) {
      await land(page, puzzle.size, [c]);
      await expect(refusal).toBeVisible();
      await expect(page.locator(".kn-spot.on")).toHaveCount(from === puzzle.knight ? 0 : 1);
    }
    if (from === puzzle.knight) {
      await expect(send).toBeDisabled();
      await land(page, puzzle.size, [route[0]]);
      await expect(refusal).toHaveCount(0);
    }
  }
  await land(page, puzzle.size, route.slice(1, 5));
  await expect(verdict(page)).toBeEmpty();
  await land(page, puzzle.size, [route[2]]); // back to number 3
  await expect(page.getByText("3 of 8 circles.")).toBeVisible();
  await send.click();
  await expect(verdict(page)).toHaveText(/^Not yet\. The knight didn't land on every circle/);
  await land(page, puzzle.size, route.slice(3));
  await send.click();
  await expect(verdict(page)).toHaveText("Correct!");
  await teacherSees(page, /Numbered 3 of 8 circles/, /Right.*8 of 8 circles/);
});

test("Knight Errands takes “It can't be done” when that's true, and says why", async ({ page }) => {
  const set = errands.generate({ seed: 1, level: 5, count: 6 });
  await open(page, "knight-errands", 5);
  const cannot = page.getByRole("button", { name: "It can't be done" });
  for (const [i, puzzle] of set.entries()) {
    const [route] = explore(puzzle).routes;
    await expect(page.getByText(`Problem ${i + 1} of 6`)).toBeVisible();
    await cannot.click();
    if (route) {
      await expect(verdict(page)).toHaveText("Not yet. There is a way to do this one.");
      await land(page, puzzle.size, route);
      await page.getByRole("button", { name: "Check my route" }).click();
    } else await expect(page.getByText(/^Right, it can't be done\. (Every move|At least two)/)).toBeVisible();
    await expect(verdict(page)).toHaveText("Correct!");
    await page.getByRole("button", { name: i < 5 ? "Next problem" : "Finish" }).click();
  }
  await expect(page.getByText("2 of 6 right first time, 4 more with another try or a hint.")).toBeVisible();
});

test("Knight Errands asks its questions, then makes puzzles that a link brings back", async ({ page }) => {
  const seen = watch(page);
  await page.goto(`${PRACTICE_SITE}/#/v/knight-errands`);
  await expect(page.getByText("Can the knight land on all five circles?")).toBeVisible({ timeout: 20_000 });
  await land(page, 4, [9]);
  await expect(page.getByText("The knight can't get there in one move.")).toBeVisible();
  // By keyboard: from the start square, down two and left one.
  await page.getByRole("button", { name: /^Start, / }).focus();
  for (const key of ["ArrowDown", "ArrowLeft", "Enter"]) await page.keyboard.press(key);
  await expect(page.getByText("1 of 5 circles.")).toBeVisible();
  await land(page, 4, [14, 7, 9, 0]);
  await expect(page.getByText("You did it! Is there any other way?")).toBeVisible();
  await page.getByRole("button", { name: "I'm ready for some questions" }).click();
  for (const [i, { prompt, options }] of WALK.entries()) {
    await expect(page.getByText(prompt)).toBeVisible();
    await page.getByRole("button", { name: options.find((o) => o.correct)!.label, exact: true }).click();
    // The last board can't be done, so the reason is drawn before going on.
    await expect(
      page.getByRole("img", { name: /no light circle for number 8, and a dark one is left over/ }),
    ).toHaveCount(i + 1 < WALK.length ? 0 : 1);
    await page.getByRole("button", { name: i + 1 < WALK.length ? "Next question" : "Finish" }).click();
  }
  await page.getByRole("button", { name: "4. Twelve circles" }).click();
  await page.getByRole("button", { name: "New puzzle" }).click();
  await expect(page.getByText("Can the knight land on all 12 circles?")).toBeVisible();
  await expect(page.locator(".kn-spot")).toHaveCount(13);

  // A student link holds the puzzle itself, so it can't change when the maker does.
  const [puzzle] = errands.generate({ seed: 7, level: 5, count: 1 });
  const link = lz.compressToEncodedURIComponent(
    JSON.stringify({ v: 1, p: { puzzle: writePuzzle(puzzle) }, lock: ["*"] }),
  );
  await page.goto(`${PRACTICE_SITE}/#/v/knight-errands?s=${link}`);
  await expect(page.getByText("Can the knight land on all 8 circles?")).toBeVisible();
  for (const s of puzzle.circles)
    await expect(
      page.getByRole("button", { name: `Empty circle, row ${Math.floor(s / 5) + 1}, column ${(s % 5) + 1},` }),
    ).toBeVisible();
  await expect(page.getByRole("button", { name: "New puzzle" })).toHaveCount(0); // the link is locked
  expect(seen.errors).toEqual([]);
});

/** Puts signs in the circles of Signs Wanted, starting from the first. */
const fill = async (page: Page, signs: readonly (keyof typeof SIGNS)[]) => {
  for (const [i, sign] of signs.entries()) {
    await page.locator(".sw-circle").nth(i).click();
    const piece = page
      .getByRole("group", { name: "Signs" })
      .getByRole("button", { name: SIGNS[sign].name, exact: true });
    // Pressing the sign that's already there would take it out.
    if ((await piece.getAttribute("aria-pressed")) !== "true") await piece.click();
  }
};

test("Signs Wanted marks nothing until the whole puzzle is sent, then marks each line", async ({ page }) => {
  const [grid] = signsWanted.generate({ seed: 1, level: 4, count: 1 });
  const [answer] = solveSigns(grid);
  await open(page, "signs-wanted", 4, 1);
  const send = page.getByRole("button", { name: "Check my signs" });
  await fill(page, ["=", "=", "="]);
  await expect(send).toBeDisabled();
  await fill(page, ["=", "=", "+", "+"]);
  await expect(page.locator(".sw-mark")).toHaveCount(0);
  await expect(verdict(page)).toBeEmpty();
  await send.click();
  await expect(verdict(page)).toHaveText(/^Not yet\. One of your lines has two = signs/);
  await expect(page.locator(".sw-mark.wrong").first()).toBeVisible();
  await expect(send).toBeDisabled(); // the same answer can't be sent twice
  await fill(page, answer);
  await expect(page.locator(".sw-mark.wrong")).toHaveCount(0);
  await send.click();
  await expect(verdict(page)).toHaveText("Correct!");
  await expect(page.locator(".sw-mark.right")).toHaveCount(4);
  await teacherSees(page, /of 4 lines right\. Row 1: .* = .* = /, /Right.*4 of 4 lines right/);
});

test("Signs Wanted weighs a line, asks its questions, then makes puzzles that a link brings back", async ({ page }) => {
  const seen = watch(page);
  await page.goto(`${PRACTICE_SITE}/#/v/signs-wanted`);
  await expect(page.getByText("Can = come first?")).toBeVisible({ timeout: 20_000 });
  await fill(page, ["+", "="]);
  await expect(page.getByRole("img", { name: /The left side is heavier/ })).toBeVisible();
  await expect(page.getByText("2 + 6 = 4 isn't true.")).toBeVisible();
  // By keyboard: the arrows go along the circles, and then along the signs.
  await page.locator(".sw-circle").nth(1).focus();
  for (const key of ["ArrowLeft", "Enter"]) await page.keyboard.press(key);
  await page.getByRole("button", { name: "plus", exact: true }).focus();
  for (const key of ["ArrowRight", "ArrowRight", "Enter"]) await page.keyboard.press(key);
  await expect(page.getByText("There are two = signs.")).toBeVisible();
  await fill(page, ["=", "-"]);
  await expect(page.getByRole("img", { name: /It balances/ })).toBeVisible();
  await expect(page.getByText("Found so far: 2 = 6 − 4")).toBeVisible();
  await page.getByRole("button", { name: "I'm ready for some questions" }).click();
  for (const [i, { prompt, options }] of SIGNS_WALK.entries()) {
    await expect(page.getByText(prompt)).toBeVisible();
    await page.getByRole("button", { name: options.find((o) => o.correct)!.label, exact: true }).click();
    await page.getByRole("button", { name: i + 1 < SIGNS_WALK.length ? "Next question" : "Finish" }).click();
  }
  await page.getByRole("button", { name: "3. Nine circles" }).click();
  await page.getByRole("button", { name: "New puzzle" }).click();
  await expect(page.getByText("Fill every circle with a sign")).toBeVisible();
  await expect(page.locator(".sw-circle")).toHaveCount(9);

  const [grid] = signsWanted.generate({ seed: 7, level: 5, count: 1 });
  const link = lz.compressToEncodedURIComponent(JSON.stringify({ v: 1, p: { puzzle: writeSigns(grid) }, lock: ["*"] }));
  await page.goto(`${PRACTICE_SITE}/#/v/signs-wanted?s=${link}`);
  await expect(page.locator(".sw-number")).toHaveText(
    [...grid.rows, ...grid.columns].flat().map((n) => String(n).replace("-", "−")),
  );
  await expect(page.getByRole("button", { name: "New puzzle" })).toHaveCount(0); // the link is locked
  await fill(page, solveSigns(grid)[0]);
  await expect(page.getByText("Every row and every column is true.")).toBeVisible();
  expect(seen.errors).toEqual([]);
});

const minus = (n: number) => String(n).replace("-", "−");
/** Puts numbers in the empty squares of Crossed Facts, along each row in turn. */
const write = async (page: Page, numbers: readonly number[]) => {
  for (const [i, n] of numbers.entries()) {
    await page.locator("button.cf-square").nth(i).click();
    const piece = page.getByRole("group", { name: "Numbers" }).getByRole("button", { name: minus(n), exact: true });
    // Pressing the number that's already there would take it out.
    if ((await piece.getAttribute("aria-pressed")) !== "true") await piece.click();
  }
};
/** The numbers for the empty squares, in order. */
const answerTo = (grid: ReturnType<typeof facts.generate>[number]) =>
  solveFacts(grid)[0].filled.filter((_, i) => grid.given[i] === null);

test("Crossed Facts marks nothing until the whole puzzle is sent, then marks each fact", async ({ page }) => {
  // A part is missing, so adding is the tempting mistake.
  let seed = 1;
  const made = () => facts.generate({ seed, level: 2, count: 1 })[0];
  while (made().given.includes(solveFacts(made())[0].total) === false) seed++;
  const grid = made();
  const { parts, total } = solveFacts(grid)[0];
  const part = parts.find((p) => grid.given.includes(p))!;
  const right = answerTo(grid);
  await open(page, "crossed-facts", 2, 1, `seed=${seed}`);
  const send = page.getByRole("button", { name: "Check my numbers" });
  await expect(send).toBeDisabled();
  await write(
    page,
    right.map((n) => (grid.given.includes(n) ? n : total + part)),
  );
  await expect(page.locator(".cf-mark")).toHaveCount(0);
  await expect(verdict(page)).toBeEmpty();
  await send.click();
  await expect(verdict(page)).toHaveText(/^Not yet\. The total is already showing/);
  await expect(page.locator(".cf-mark.wrong").first()).toBeVisible();
  await expect(send).toBeDisabled(); // the same answer can't be sent twice
  await write(page, right);
  await send.click();
  await expect(verdict(page)).toHaveText("Correct!");
  await expect(page.locator(".cf-mark.right")).toHaveCount(4);
  await teacherSees(page, /of 4 facts right\. (Row|Column) /, /Right.*4 of 4 facts right/);
});

test("Crossed Facts tests lengths, asks its questions, then makes puzzles that a link brings back", async ({
  page,
}) => {
  const seen = watch(page);
  await page.goto(`${PRACTICE_SITE}/#/v/crossed-facts`);
  await expect(page.getByText("How many true things can you write about this bar?")).toBeVisible({ timeout: 20_000 });
  const length = (n: number) => page.getByRole("group", { name: "Lengths" }).getByRole("button", { name: String(n) });
  // Dragged.
  for (const [n, box] of [
    [5, "First"],
    [7, "Second"],
    [12, "Last"],
  ] as const) {
    const from = (await length(n).boundingBox())!;
    const to = (await page.getByRole("button", { name: `${box} box` }).boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
    await page.mouse.up();
    await expect(page.getByRole("button", { name: `${box} box: ${n}` })).toBeVisible();
  }
  await expect(page.getByText("5 + 7 = 12 is true.")).toBeVisible();
  // Clicked, which starts a new statement.
  await page.getByRole("button", { name: "minus" }).click();
  await expect(page.getByText("5 − 7 is −2, not 12.")).toBeVisible();
  for (const n of [12, 7, 5]) await length(n).click();
  await expect(page.getByText("12 − 7 = 5 is true.")).toBeVisible();
  await expect(page.getByText("True so far: 5 + 7 = 12, 12 − 7 = 5")).toBeVisible();
  await page.getByRole("button", { name: "I'm ready for some questions" }).click();
  for (const [i, { prompt, options }] of FACTS_WALK.entries()) {
    await expect(page.getByText(prompt)).toBeVisible();
    await page.getByRole("button", { name: options.find((o) => o.correct)!.label, exact: true }).click();
    await page.getByRole("button", { name: i + 1 < FACTS_WALK.length ? "Next question" : "Finish" }).click();
  }
  await page.getByRole("button", { name: "3. Fewer clues" }).click();
  await page.getByRole("button", { name: "New puzzle" }).click();
  await expect(page.locator(".cf-square.given")).toHaveCount(3);
  // By keyboard: the arrows go between the empty squares.
  await page.locator("button.cf-square").first().focus();
  const empty = page.locator("button.cf-square");
  const last = (await empty.count()) - 1;
  expect(last).toBeGreaterThan(0);
  // The puzzle is random, but Right goes through them all in reading order, and Left comes back.
  for (let i = 1; i <= last; i++) {
    await page.keyboard.press("ArrowRight");
    await expect(empty.nth(i)).toBeFocused();
  }
  for (let i = 0; i < last; i++) await page.keyboard.press("ArrowLeft");
  await expect(empty.first()).toBeFocused();

  const [grid] = facts.generate({ seed: 7, level: 5, count: 1 });
  const link = lz.compressToEncodedURIComponent(JSON.stringify({ v: 1, p: { puzzle: writeFacts(grid) }, lock: ["*"] }));
  await page.goto(`${PRACTICE_SITE}/#/v/crossed-facts?s=${link}`);
  await expect(page.locator(".cf-square")).toHaveText(grid.given.map((n) => (n === null ? "" : minus(n))));
  await expect(page.getByRole("button", { name: "New puzzle" })).toHaveCount(0); // the link is locked
  await write(page, answerTo(grid));
  await expect(page.getByText(/^All four facts use /)).toBeVisible();
  expect(seen.errors).toEqual([]);
});

/** Clicks numbers in one group of Odd Sum Out by their places. */
const choose = async (page: Page, group: number, places: readonly number[]) => {
  const numbers = page.locator(".os-group").nth(group).locator(".os-number");
  for (const place of places) await numbers.nth(place).click();
};

/** The same in the last group, whose numbers are the answers of the other four. */
const chooseLast = async (page: Page, answers: readonly number[], fact: readonly number[]) => {
  for (const g of fact) await choose(page, g, [answers[g]]);
};

test("Odd Sum Out turns groups into the last group, and marks nothing until it's all sent", async ({ page }) => {
  const [puzzle] = sums.generate({ seed: 1, level: 2, count: 1 });
  const [facts] = solve(puzzle);
  await open(page, "odd-sum-out", 2, 1);
  const send = page.getByRole("button", { name: "Check my answers" });
  const shown = page.locator(".os-number.here");
  const [made, a, b] = facts[1];
  await expect(shown).toHaveCount(16);
  for (const g of [0, 2, 3]) await choose(page, g, facts[g]);
  await expect(shown).toHaveCount(3 + 4); // three groups are one number now
  await expect(page.locator(".os-number.here.asking")).toHaveCount(3); // and look like questions until they're sent
  await choose(page, 1, [a, made, b]); // one of the parts, as if it were the sum
  await expect(page.getByText("The four answers came together.")).toBeVisible();
  await expect(shown).toHaveText([0, 1, 2, 3].map((g) => String(puzzle.groups[g][g === 1 ? a : facts[g][0]])));
  await expect(send).toBeDisabled();
  const answers = facts.slice(0, 4).map(([n]) => n);
  await chooseLast(page, answers.with(1, a), facts[4]);
  await expect(page.locator(".os-note")).toHaveCount(5);
  await expect(page.locator(".os-note:is(.right, .wrong)")).toHaveCount(0);
  await send.click();
  await expect(verdict(page)).toHaveText(/^Not yet\. You have three numbers that belong together/);
  await expect(page.locator(".os-note.right")).toHaveCount(3);
  await expect(page.locator(".os-note.wrong")).toHaveAccessibleName(/^Group 2: .*not yet\. Change it$/);
  await expect(page.getByText("Click what has a cross to open it again.")).toBeVisible();
  await page.locator(".os-note.wrong").click(); // it opens again, and the last group with it
  await expect(page.locator(".os-note")).toHaveCount(3);
  await choose(page, 1, facts[1]);
  await chooseLast(page, answers, facts[4]);
  await send.click();
  await expect(verdict(page)).toHaveText("Correct!");
  const final = (lastGroup(puzzle, facts) as number[])[facts[4][0]];
  await expect(shown).toHaveText([String(final)]);
  await expect(page.locator(".os-number.asking")).toHaveCount(0);
  await expect(page.getByText(`The final answer is ${final}.`)).toBeVisible();
  await teacherSees(page, /3 of 4 groups right.*Group 2: /, /Right.*4 of 4 groups right/);
});

test("Odd Sum Out asks its questions, then makes puzzles that a link brings back", async ({ page }) => {
  const seen = watch(page);
  await page.goto(`${PRACTICE_SITE}/#/v/odd-sum-out`);
  await expect(page.getByText("Which number is two of the others added together?")).toBeVisible({ timeout: 20_000 });
  await choose(page, 0, [2, 1, 3]);
  await expect(page.getByText("3 + 9 is 12, not 14.")).toBeVisible();
  await choose(page, 0, [2]); // it opens with the answer still chosen, so take that back
  // By keyboard: the arrows go along the numbers.
  await page.getByRole("button", { name: /^9/ }).first().focus();
  for (const key of ["ArrowLeft", "ArrowLeft", "ArrowLeft", "Enter", "ArrowRight", "Enter"])
    await page.keyboard.press(key);
  await choose(page, 0, [3]);
  await expect(page.getByText("Yes! 3 + 9 = 12.")).toBeVisible();
  await page.getByRole("button", { name: "I'm ready for some questions" }).click();
  for (const [i, { prompt, options }] of SUM_WALK.entries()) {
    await expect(page.getByText(prompt)).toBeVisible();
    await page
      .getByRole("button", { name: options.find((o) => o.correct)!.label, exact: true })
      .last()
      .click();
    await page.getByRole("button", { name: i + 1 < SUM_WALK.length ? "Next question" : "Finish" }).click();
  }
  await page.getByRole("button", { name: "3. Up to 99" }).click();
  await page.getByRole("button", { name: "New puzzle" }).click();
  await expect(page.locator(".os-number")).toHaveCount(4 * 4);

  const [puzzle] = sums.generate({ seed: 7, level: 5, count: 1 });
  const link = lz.compressToEncodedURIComponent(
    JSON.stringify({ v: 1, p: { puzzle: writeSums(puzzle) }, lock: ["*"] }),
  );
  await page.goto(`${PRACTICE_SITE}/#/v/odd-sum-out?s=${link}`);
  await expect(page.locator(".os-number")).toHaveText(puzzle.groups.flat().map(String));
  await expect(page.getByRole("button", { name: "New puzzle" })).toHaveCount(0); // the link is locked
  const [facts] = solve(puzzle);
  for (const [g, fact] of facts.slice(0, 4).entries()) await choose(page, g, fact);
  await chooseLast(
    page,
    facts.map(([n]) => n),
    facts[4],
  );
  await expect(page.getByText(/^The final answer is \d+\.$/)).toBeVisible();
  expect(seen.errors).toEqual([]);
});

/** Goes to something with the Tab key alone, and presses Enter or another key on it. */
const pressOn = async (page: Page, target: ReturnType<Page["locator"]>, key = "Enter") => {
  await expect(target).toBeVisible();
  for (let i = 0; i < 80; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return page.keyboard.press(key);
    await page.keyboard.press("Tab");
  }
  throw new Error("The keyboard can't get there");
};

test("Are You Sure? counts regions, breaks a formula, and gives reasons, by mouse and keyboard", async ({ page }) => {
  const seen = watch(page);
  await page.goto(`${PRACTICE_SITE}/#/v/are-you-sure`);
  const add = page.getByRole("button", { name: "Add a dot" });
  await expect(add).toBeVisible({ timeout: 20_000 });
  for (const regions of [2, 4, 8, 16]) {
    await add.click();
    await expect(page.getByRole("cell", { name: String(regions), exact: true }).last()).toBeVisible();
    await expect(page.getByText("Counting")).toHaveCount(0);
  }
  await expect(add).toHaveCount(0); // a guess comes first
  for (let i = 0; i < 16; i++) await page.getByRole("button", { name: "One more" }).click();
  await page.getByRole("button", { name: "Lock in my guess" }).click();
  await add.click();
  await expect(page.getByText("31 regions. You guessed 32.")).toBeVisible();
  const figure = (n: number) => page.getByRole("group", { name: new RegExp(`6 dots.* making ${n} regions`) });
  // However a dot moves, no region is lost.
  const dot = page.getByRole("slider", { name: "Dot 1" });
  const before = await dot.getAttribute("aria-valuenow");
  await dot.focus();
  for (let i = 0; i < 30; i++) await page.keyboard.press("ArrowLeft");
  expect(await dot.getAttribute("aria-valuenow")).not.toBe(before);
  await expect(figure(31)).toBeVisible();
  const second = (await page.getByRole("slider", { name: "Dot 2" }).boundingBox())!;
  await page.mouse.move(second.x + 22, second.y + 22);
  await page.mouse.down();
  for (let i = 1; i <= 25; i++) await page.mouse.move(second.x + 22 - 12 * i, second.y + 22 - 10 * i);
  await page.mouse.up();
  await expect(figure(31)).toBeVisible();
  const go = () => page.getByRole("button", { name: "Next", exact: true }).click();
  /** Goes through a reason, a step at a time. */
  const reason = async (steps: number) => {
    await page.getByRole("button", { name: "Show me why" }).click();
    for (let i = 1; i < steps; i++) await page.getByRole("button", { name: "Next step" }).click();
    await expect(page.getByRole("button", { name: "See it again" })).toBeVisible();
  };
  const answer = async (steps: typeof ODDS_WALK) => {
    for (const [i, { options }] of steps.entries()) {
      await page.getByRole("button", { name: options.find((o) => o.correct)!.label, exact: true }).click();
      await page.getByRole("button", { name: i + 1 < steps.length ? "Next question" : "Finish" }).click();
    }
  };
  await reason(4);
  await expect(page.getByRole("row", { name: "Crossings 0 0 0 1 5 15" })).toBeVisible();

  await go();
  await page.getByRole("button", { name: "n = 11" }).click();
  await expect(page.getByText("Is there a smaller n that breaks it too?")).toBeVisible();
  await page.getByRole("button", { name: "n = 10" }).click();
  await expect(page.getByText("11 × 11, not prime")).toBeVisible();
  await page.getByRole("button", { name: "n² + n + 17" }).click();
  await page.getByRole("button", { name: "n = 16" }).click();
  await expect(page.getByText("17 × 17, not prime")).toBeVisible();

  await go();
  for (const [i, claim] of SORTS.entries()) {
    const truth = verdictFrom(claim, claim.pool);
    await page.getByRole("button", { name: `Claim ${i + 1}` }).click();
    await page.getByRole("button", { name: truth[0].toUpperCase() + truth.slice(1), exact: true }).click();
    if (truth === "sometimes") {
      await expect(page.getByText("find one number that works and one that doesn't")).toBeVisible();
      for (const n of ["0", "5"]) await page.getByRole("button", { name: n, exact: true }).click();
    }
    await expect(page.getByText(claim.because)).toBeVisible();
  }

  await go();
  await page.getByRole("button", { name: "Slide them together" }).click();
  await page.getByRole("button", { name: "2 more" }).first().click();
  await expect(page.getByRole("img", { name: /^7 dots and 7 dots.*joined to make a pair/ })).toBeVisible();
  await answer(ODDS_WALK);

  await go();
  for (const [i, a] of ARGUMENTS.entries()) {
    await page.getByRole("button", { name: a.proves ? "No, it doesn't" : "Yes, it proves it" }).click();
    await expect(page.getByText(a.nudge)).toBeVisible();
    await page.getByRole("button", { name: a.proves ? "Yes, it proves it" : "No, it doesn't" }).click();
    await expect(page.getByText(a.because)).toBeVisible();
    if (i + 1 < ARGUMENTS.length) await page.getByRole("button", { name: "Next one" }).click();
  }

  await go();
  const end = page.getByRole("slider", { name: "First line, end 1" });
  await end.focus();
  for (let i = 0; i < 60; i++) await page.keyboard.press("ArrowLeft"); // it stops before the lines meet
  await expect(
    page.getByRole("group", { name: "Angles a and c are 26 degrees each. Angles b and d are 154" }),
  ).toBeVisible();
  await reason(3);

  await go();
  await page.getByRole("slider", { name: "Crossing line, end 1" }).focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("group", { name: "angle e at the bottom are 70 degrees each" })).toBeVisible();
  await reason(3);

  await go();
  const top = page.getByRole("slider", { name: "Top of the triangle" });
  const from = (await top.boundingBox())!;
  await page.mouse.move(from.x + 22, from.y + 22);
  await page.mouse.down();
  for (let i = 1; i <= 20; i++) {
    await page.mouse.move(from.x + 22 + 7 * i, from.y + 22 + 3 * i);
    await expect(page.getByText(/^\d+° \+ \d+° \+ \d+° = 180°$/)).toBeVisible();
  }
  await page.mouse.up();
  await expect(page.getByText("58° + 47° + 75° = 180°")).toHaveCount(0); // it moved
  await reason(4);
  await answer(TRIANGLE_WALK);

  await go();
  await expect(page.getByText("Counterexample", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "New problem" }).click();
  await expect(page.getByText("Is this always, sometimes or never true?")).toBeVisible();
  expect(seen.errors).toEqual([]);
});

test("Are You Sure? builds proofs with only the keyboard", async ({ page }) => {
  const claims = areYouSure.generate({ seed: 1, level: 1, count: 6, mode: "build" });
  await open(page, "are-you-sure", 1);
  for (const p of claims) {
    if (p.kind !== "judge") throw new Error("the wrong kind of problem");
    const answer = verdictOf(p.claim);
    const inGroup = (group: string, name: string) =>
      page.getByRole("group", { name: group, exact: true }).getByRole("button", { name, exact: true });
    await pressOn(page, page.getByRole("button", { name: answer[0].toUpperCase() + answer.slice(1), exact: true }));
    if (answer === "sometimes") {
      const works = WORKS[p.claim][1];
      await pressOn(page, inGroup("Choose a number that works", show(p.numbers.find(works)!)));
      await pressOn(page, inGroup("Choose a number that doesn't", show(p.numbers.find((n) => !works(n))!)));
    } else await pressOn(page, inGroup("Which reason proves it?", claimOf(p.claim)!.because));
    await pressOn(page, page.getByRole("button", { name: "Check my answer" }), "Space");
    await expect(verdict(page)).toHaveText("Correct!");
    await page.keyboard.press("Enter"); // the next button has the focus
  }
  await expect(page.getByText("6 of 6 right first time.")).toBeVisible();

  const [proof] = areYouSure.generate({ seed: 1, level: 2, count: 1, mode: "build" });
  if (proof.kind !== "order") throw new Error("the wrong kind of problem");
  await open(page, "are-you-sure", 2, 1);
  const choice = (id: string) => page.locator(".pf-cards .pf-card").nth(proof.cards.indexOf(id));
  const order = ORDERS[proof.proof][0].split(" ");
  // The last two the wrong way around, then both out and back in with clicks alone.
  const [y, z] = order.slice(-2);
  for (const id of [...order.slice(0, -2), z, y]) await pressOn(page, choice(id));
  await pressOn(page, page.getByRole("button", { name: "Check my proof" }));
  await expect(verdict(page)).toHaveText(/^Not yet\. The marked step uses something/);
  await expect(page.locator(".pf-space.loose")).toHaveAttribute("data-space", String(order.length - 2));
  // The arrow keys move a card a space, and the keyboard stays with it.
  const step = (n: number) => page.locator(`[data-space="${n - 1}"] .pf-card`);
  await pressOn(page, step(order.length), "ArrowUp");
  await expect(step(order.length - 1)).toBeFocused();
  await expect(page.locator(".pf-space.loose")).toHaveCount(0);
  await pressOn(page, page.getByRole("button", { name: "Check my proof" }));
  await expect(verdict(page)).toHaveText("Correct!");
});

test("Are You Sure? lets a mouse drag cards, and clicks swap them and take them out", async ({ page }) => {
  const [proof] = areYouSure.generate({ seed: 2, level: 2, count: 1, mode: "build" });
  if (proof.kind !== "order") throw new Error("the wrong kind of problem");
  await page.goto(`${PRACTICE_SITE}/#/dev/practice/are-you-sure?level=2&count=1&seed=2`);
  const cards = page.locator(".pf-cards .pf-card");
  await expect(cards.first()).toBeVisible({ timeout: 20_000 });
  const drag = async (from: ReturnType<Page["locator"]>, space: number) => {
    await from.click({ trial: true }); // waits until it stops sliding
    const a = (await from.boundingBox())!;
    const b = (await page.locator(`[data-space="${space}"]`).boundingBox())!;
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 6 });
    await page.mouse.up();
  };
  const order = ORDERS[proof.proof][0].split(" ");
  for (const [i, id] of [...order.entries()].reverse()) await drag(cards.nth(proof.cards.indexOf(id)), i);
  await drag(page.locator('[data-space="0"] .pf-card'), 1); // swaps the first two
  await expect(cards.nth(proof.cards.indexOf(order[0])).locator(".pf-tag")).toHaveText("Step 2");
  await drag(page.locator('[data-space="0"] .pf-card'), 1);
  const placed = (space: number) => page.locator(`[data-space="${space}"] .pf-card`);
  // Click one and then another to swap them, and back again.
  for (const now of ["Step 2", "Step 1"]) {
    await placed(0).click();
    await placed(1).click();
    await expect(cards.nth(proof.cards.indexOf(order[0])).locator(".pf-tag")).toHaveText(now);
  }
  await placed(1).click();
  await placed(1).click(); // twice takes it out
  await expect(page.getByRole("button", { name: "Check my proof" })).toBeDisabled();
  await cards.nth(proof.cards.indexOf(order[1])).click();
  await page.getByRole("button", { name: "Check my proof" }).click();
  await expect(verdict(page)).toHaveText("Correct!");
});

test("Are You Sure? lets a finger drag a card by its grip, and scroll anywhere else", async ({ browser }) => {
  const [proof] = areYouSure.generate({ seed: 2, level: 2, count: 1, mode: "build" });
  if (proof.kind !== "order") throw new Error("the wrong kind of problem");
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.goto(`${PRACTICE_SITE}/#/dev/practice/are-you-sure?level=2&count=1&seed=2`);
  const cards = page.locator(".pf-cards .pf-card");
  await expect(cards.first()).toBeVisible({ timeout: 20_000 });
  for (let i = 0; i < (await cards.count()); i++) await cards.nth(i).tap();
  const at = (space: number) => page.locator(`[data-space="${space}"] .pf-card`);
  await at(0).scrollIntoViewIfNeeded();
  const [one, two] = [await at(0).getAttribute("aria-label"), await at(1).getAttribute("aria-label")];
  const touch = await context.newCDPSession(page);
  const swipe = async (from: { x: number; y: number }, by: number) => {
    const point = (y: number) => [{ x: from.x, y }];
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point(from.y) });
    for (let i = 1; i <= 8; i++)
      await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: point(from.y + (by * i) / 8) });
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  const a = (await at(0).boundingBox())!;
  const b = (await at(1).boundingBox())!;
  await swipe({ x: a.x + 40, y: a.y + a.height / 2 }, b.y - a.y); // not on the grip
  expect(await at(0).getAttribute("aria-label")).toBe(one);
  await at(0).scrollIntoViewIfNeeded();
  const g = (await at(0).locator(".pf-grip").boundingBox())!;
  await swipe({ x: g.x + g.width / 2, y: g.y + g.height / 2 }, b.y - a.y);
  const words = (label: string | null) => label!.replace(/^Step \d: /, "");
  await expect.poll(async () => words(await at(0).getAttribute("aria-label"))).toBe(words(two));
  expect(words(await at(1).getAttribute("aria-label"))).toBe(words(one));
  await context.close();
});

for (const level of [3, 4, 5])
  test(`Are You Sure? builds geometry proofs at level ${level}`, async ({ page }) => {
    const seen = watch(page);
    const problems = areYouSure.generate({ seed: 6, level, count: 2, mode: "build" });
    await open(page, "are-you-sure", level, 2, "seed=6&mode=build");
    for (const [n, p] of problems.entries()) {
      if (p.kind !== "prove") throw new Error("the wrong kind of problem");
      const right = solveProof(p);
      if (!("order" in right)) throw new Error("not an order");
      const cards = page.locator(".pf-cards .pf-card");
      const check = page.getByRole("button", { name: "Check my proof" });
      const reason = (space: number) => page.locator(`[data-space="${space}"] .pf-why-now`);
      const choose = async (space: number, id: string) => {
        await pressOn(page, reason(space));
        const says = factSays(id as never);
        await pressOn(
          page,
          page.getByRole("list", { name: /^Reasons for/ }).getByRole("button", { name: says, exact: true }),
        );
        await expect(reason(space)).toBeFocused();
      };
      // The first by mouse and the second by keyboard, each with a mistake first.
      const extra = p.cards.findIndex((id) => id.startsWith("x"));
      const start = extra >= 0 ? [extra, ...right.order.slice(1)] : [...right.order].reverse();
      for (const card of start) await (n === 0 ? cards.nth(card).click() : pressOn(page, cards.nth(card)));
      if (level === 5) {
        await expect(check).toBeDisabled();
        for (let i = 0; i < start.length; i++) if (await reason(i).count()) await choose(i, "parts");
      }
      await pressOn(page, check);
      await expect(verdict(page)).toHaveText(/^Not yet\./);
      await expect(page.locator(".pf-loose")).toHaveText(
        extra >= 0 ? "This step doesn't belong." : "This step comes too early.",
      );
      if (extra >= 0) {
        // Click the bad step and then the missing one, to use it instead.
        await page.locator('[data-space="0"] .pf-card').click();
        await cards.nth(right.order[0]).click();
      } else for (let i = 0; i < start.length; i++) await moveTo(page, right.order[i], i, p.cards.length);
      if ("because" in right) {
        const asked = right.because.flatMap((id, i) => (id ? [i] : []));
        for (const i of asked) await choose(i, p.proof);
        await pressOn(page, check);
        await expect(verdict(page)).toHaveText(/the very thing you're proving/);
        await expect(page.locator(".pf-loose")).toHaveText("This reason doesn't fit.");
        for (const i of asked) await choose(i, right.because[i]!);
      }
      await pressOn(page, check);
      await expect(verdict(page)).toHaveText("Correct!");
      await page.getByRole("button", { name: /Next problem|Finish/ }).click();
    }
    expect(seen.errors).toEqual([]);
  });

/** Moves a card in a proof up to a space with the arrow keys. */
async function moveTo(page: Page, card: number, space: number, count: number) {
  const tag = page.locator(".pf-cards .pf-card").nth(card).locator(".pf-tag");
  for (let i = 0; i < count; i++) {
    const at = Number((await tag.textContent())!.replace("Step ", "")) - 1;
    if (at === space) return;
    await page.locator(`[data-space="${at}"] .pf-card`).focus();
    await page.keyboard.press("ArrowUp");
    await expect(tag).toHaveText(`Step ${at}`);
  }
}

/** The lowest contrast between any words inside these and what's behind them. 4.5 is easy enough to read. */
const palest = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((all) => {
    const rgb = (color: string) => (color.match(/[\d.]+/g) ?? []).map(Number);
    const light = (color: string) =>
      rgb(color)
        .slice(0, 3)
        .map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4))
        .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
    const contrasts = all.flatMap((box) => {
      const behind = light(getComputedStyle(box).backgroundColor);
      return [box, ...box.querySelectorAll("*")]
        .filter((el) => [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim()))
        .map((el) => light(getComputedStyle(el).color))
        .map((words) => (Math.max(words, behind) + 0.05) / (Math.min(words, behind) + 0.05));
    });
    return Math.min(...contrasts);
  });

for (const level of [1, 2, 3, 4, 5])
  test(`Are You Sure? finds the bad step at level ${level}`, async ({ page }) => {
    const problems = areYouSure.generate({ seed: 4, level, count: 2, mode: "spot" });
    await open(page, "are-you-sure", level, 2, "seed=4&mode=spot");
    for (const p of problems) {
      if (p.kind === "judge" || p.kind === "order" || p.kind === "prove") throw new Error("the wrong kind of problem");
      const { step, reason } = flawIn(p);
      const choice = (kind: keyof typeof FLAWS) => page.locator(".eqv-choices button", { hasText: FLAWS[kind].name });
      const steps = page.locator(".eqv-spot-steps li button");
      const other = step === 0 ? 1 : 0;
      await page.getByRole("button", { name: "Skip to the end" }).click();
      await steps.nth(other).click();
      if (p.kind === "critique") await expect(page.getByText(`The picture for step ${other + 1}`)).toBeVisible();
      await choice(reason).click();
      await expect(verdict(page)).toHaveText(/^Not yet\. That step is fine/);
      // Green and red are for the student's answer, so no step is ever either.
      await expect(steps.nth(other)).toHaveClass("fine");
      await steps.nth(step).click();
      await choice(p.reasons.find((r) => r !== reason)!).click();
      await expect(page.locator(".eqv-not-this")).toBeVisible();
      await choice(reason).click();
      await expect(verdict(page)).toHaveText("Correct!");
      expect(await palest(page, "button.right")).toBeGreaterThan(4.5);
      await expect(page.locator(".eqv-spot-steps :is(.right, .wrong)")).toHaveCount(0);
      await expect(steps.nth(step)).toHaveClass("found");
      await expect(steps.nth(step)).toContainText("The mistake");
      for (const kind of [".found", ".fine"])
        expect(await palest(page, `.eqv-spot-steps ${kind}`)).toBeGreaterThan(4.5);
      await expect(page.locator(".eqv-explained")).toContainText(explain(p).why);
      await expect(page.locator(".eqv-explained")).toContainText(explain(p).fix);
      await page.getByRole("button", { name: /Next problem|Finish/ }).click();
    }
    await expect(page.getByText("0 of 2 right first time, 2 more with another try or a hint.")).toBeVisible();
  });

test("Are You Sure? links bring back the same problem, and refuse a broken one", async ({ page }) => {
  const seen = watch(page);
  const link = (problem: string) =>
    `${PRACTICE_SITE}/#/v/are-you-sure?s=${lz.compressToEncodedURIComponent(JSON.stringify({ v: 1, p: { problem }, lock: ["*"] }))}`;
  const says = (p: ProofProblem) =>
    p.kind === "judge" || p.kind === "argue"
      ? claimOf(p.claim)!.says
      : (dotProofOf(p.proof) ?? geoProofOf(p.proof))!.goal;
  for (const level of [1, 2, 3, 4, 5])
    for (const mode of ["build", "spot"]) {
      const [p] = areYouSure.generate({ seed: 9, level, count: 1, mode });
      await page.goto(link(writeProblem(p)));
      await expect(page.getByText(says(p)).first()).toBeVisible({ timeout: 20_000 });
      await expect(page.getByRole("button", { name: "New problem" })).toHaveCount(0); // the link is locked
    }
  await page.goto(link('{"kind":"judge","claim":"nothing"}'));
  await expect(page.getByText("This link's problem can't be used.")).toBeVisible();
  expect(seen.errors).toEqual([]);
});
