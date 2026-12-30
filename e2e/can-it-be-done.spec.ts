import { expect, test, type Locator, type Page } from "@playwright/test";
import lz from "lz-string";
import { PRACTICE_SITE } from "../playwright.config";
import { FLAWS } from "../src/visualizations/can-it-be-done/flaws";
import { cover, joinUp, total, unluckiest, type Pair } from "../src/visualizations/can-it-be-done/logic";
import practice, {
  explain,
  flawIn,
  whySays,
  writeProblem,
  type DoneProblem,
} from "../src/visualizations/can-it-be-done/practice";
import { COLORS, PAIR_STORIES } from "../src/visualizations/can-it-be-done/stories";
import {
  COLOR_WALK,
  HANDS_WALK,
  REASON_STEPS,
  SOCKS_WALK,
  TRY_WALK,
} from "../src/visualizations/can-it-be-done/strings";
import { watch } from "./watch";

const verdict = (page: Page) => page.locator(".set-verdict");
const open = async (page: Page, level: number, mode: string, count: number, seed = 3) => {
  await page.goto(
    `${PRACTICE_SITE}/#/dev/practice/can-it-be-done?level=${level}&count=${count}&seed=${seed}&mode=${mode}`,
  );
  await expect(page.locator(".set-player")).toBeVisible({ timeout: 20_000 });
  return practice.generate({ seed, level, mode, count });
};
const next = (page: Page) => page.getByRole("button", { name: /Next problem|See how you did|Finish/ }).click();

/** Presses in the middle of one thing, and lets go in the middle of another. */
async function drag(page: Page, from: Locator, to: Locator) {
  await from.scrollIntoViewIfNeeded();
  const [a, b] = [(await from.boundingBox())!, (await to.boundingBox())!];
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
  await page.mouse.up();
}

/** Joins people or covers squares, half by dragging and half by clicking. */
async function place(page: Page, pairs: readonly Pair[], at: (i: number) => Locator) {
  for (const [i, [a, b]] of pairs.entries()) {
    if (i % 2) await drag(page, at(a), at(b));
    else {
      await at(a).click();
      await at(b).click();
    }
  }
}
const spot = (page: Page, p: DoneProblem) => (i: number) =>
  page.locator(p.kind === "pairs" ? `[data-who="${i}"]` : `[data-square="${i}"]`);

for (const level of [1, 3])
  for (const [name, viewport] of [
    ["a Chromebook", { width: 1366, height: 768 }],
    ["a phone", { width: 375, height: 740 }],
  ] as const)
    test(`level ${level} finds a way, or a reason there isn't one, on ${name}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      const seen = watch(page);
      for (const p of await open(page, level, "solve", 2)) {
        if (p.kind !== "pairs" && p.kind !== "board") throw new Error("the wrong kind of problem");
        const way = p.kind === "pairs" ? joinUp(p.wants) : cover(p);
        const at = spot(page, p);
        const why = (w: Parameters<typeof whySays>[1]) =>
          page.getByRole("button", { name: whySays(p, w), exact: true });
        // Any two that can go together, so there's something to send.
        await place(page, way ? way.slice(0, 1) : [p.kind === "pairs" ? [0, 1] : firstTwo(p)], at);
        await page.getByRole("button", { name: "This works" }).click();
        // The same words either way, or they'd say whether it can be done.
        await expect(verdict(page)).toHaveText(/^Not yet\. It isn't finished yet/);
        await page.getByRole("button", { name: "It can't be done" }).click();
        await why("tried").click();
        await expect(verdict(page)).toHaveText(/^Not yet\. Trying many ways can't show/);
        if (way) {
          await why("settles").click();
          await expect(verdict(page)).toHaveText(/^Not yet\. There is a way/);
          await page.getByRole("button", { name: "Keep trying" }).click();
          await place(page, way.slice(1), at);
          await page.getByRole("button", { name: "This works" }).click();
        } else {
          await why("true").click();
          await expect(verdict(page)).toHaveText(/^Not yet\. That's true, but/);
          await why("settles").click();
        }
        await expect(verdict(page)).toHaveText("Correct!");
        await next(page);
      }
      expect(seen.errors).toEqual([]);
    });
const firstTwo = (p: { cols: number; rows: number; cut: readonly number[] }): Pair => {
  const s = Array.from({ length: p.cols * p.rows }, (_, i) => i).find(
    (i) => i % p.cols < p.cols - 1 && !p.cut.includes(i) && !p.cut.includes(i + 1),
  )!;
  return [s, s + 1];
};

test("level 2 builds the unluckiest grab, then says how many are certain", async ({ page }) => {
  for (const p of await open(page, 2, "solve", 2)) {
    if (p.kind !== "grab") throw new Error("the wrong kind of problem");
    const worst = unluckiest(p.counts, p.goal);
    const send = page.getByRole("button", { name: "Send it" });
    const choose = (n: number) =>
      page
        .locator(".cbd-side")
        .getByRole("button", { name: String(n), exact: true })
        .click();
    await expect(send).toBeDisabled();
    for (const [i, n] of worst.entries())
      for (let k = 0; k < n; k++) await page.getByRole("button", { name: `One more ${COLORS[i].name}` }).click();
    await choose("alike" in p.goal ? p.goal.alike : 2);
    await send.click();
    await expect(verdict(page)).toHaveText(/^Not yet\. That's enough with good luck/);
    await expect(send).toBeDisabled();
    await choose(total(worst) + 1);
    await send.click();
    await expect(verdict(page)).toHaveText("Correct!");
    await next(page);
  }
});

for (const level of [1, 2, 3])
  test(`level ${level} finds a classmate's mistake, and says why it is one`, async ({ page }) => {
    for (const p of await open(page, level, "spot", 2)) {
      if (p.kind !== "review") throw new Error("the wrong kind of problem");
      const { step, reason } = flawIn(p);
      const steps = page.locator(".eqv-spot-steps li button");
      const choice = (kind: keyof typeof FLAWS) => page.locator(".eqv-choices button", { hasText: FLAWS[kind].name });
      const other = step ? 0 : 1;
      await page.getByRole("button", { name: "Skip to the end" }).click();
      await steps.nth(other).click();
      await choice(reason).click();
      await expect(verdict(page)).toHaveText(/^Not yet\. That step is fine/);
      await expect(steps.nth(other)).toHaveClass("fine");
      await steps.nth(step).click();
      await choice(p.reasons.find((r) => r !== reason)!).click();
      await expect(page.locator(".eqv-not-this")).toBeVisible();
      await choice(reason).click();
      await expect(verdict(page)).toHaveText("Correct!");
      await expect(steps.nth(step)).toHaveClass("found");
      await expect(page.locator(".eqv-explained")).toContainText(explain(p).why);
      await expect(page.locator(".eqv-explained")).toContainText(explain(p).fix);
      await next(page);
    }
  });

/** Goes to something with Tab and the arrow keys, and presses a key on it. */
const pressOn = async (page: Page, target: Locator, key = "Enter") => {
  await expect(target).toBeVisible();
  for (let i = 0; i < 60; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return page.keyboard.press(key);
    await page.keyboard.press("Tab");
  }
  throw new Error("The keyboard can't get there");
};

test("a board can be covered with the keyboard alone", async ({ page }) => {
  // A set with a board that can be covered first.
  const seed = Array.from({ length: 50 }, (_, s) => s).find((s) => {
    const [p] = practice.generate({ seed: s, level: 3, mode: "solve", count: 1 });
    return p.kind === "board" && cover(p);
  })!;
  const [p] = await open(page, 3, "solve", 1, seed);
  if (p.kind !== "board") throw new Error("the wrong kind of problem");
  const on = () => page.evaluate(() => Number((document.activeElement as HTMLElement).dataset.square ?? -1));
  const start = page.locator('[data-square][tabindex="0"]');
  await start.focus();
  /** Walks to a square with the arrow keys, going round the ones that are cut. */
  const walk = async (to: number) => {
    const from = await on();
    const back = new Map<number, [number, string]>([[from, [from, ""]]]);
    for (const at of back.keys())
      for (const [key, by] of [
        ["ArrowLeft", -1],
        ["ArrowRight", 1],
        ["ArrowUp", -p.cols],
        ["ArrowDown", p.cols],
      ] as const) {
        const n = at + by;
        const side = Math.abs(by) === 1 && Math.floor(n / p.cols) !== Math.floor(at / p.cols);
        if (n < 0 || n >= p.rows * p.cols || side || p.cut.includes(n) || back.has(n)) continue;
        back.set(n, [at, key]);
      }
    const keys: string[] = [];
    for (let at = to; at !== from; at = back.get(at)![0]) keys.unshift(back.get(at)![1]);
    for (const k of keys) await page.keyboard.press(k);
    expect(await on()).toBe(to);
  };
  for (const [a, b] of cover(p)!) {
    await walk(a);
    await page.keyboard.press("Enter");
    await walk(b);
    await page.keyboard.press("Space");
  }
  await pressOn(page, page.getByRole("button", { name: "This works" }));
  await expect(verdict(page)).toHaveText("Correct!");
});

test("the Learn page goes from trying to a reason that settles it", async ({ page }) => {
  const seen = watch(page);
  await page.goto(`${PRACTICE_SITE}/#/v/can-it-be-done`);
  const go = () => page.getByRole("button", { name: "Next", exact: true }).click();
  const answer = async (steps: typeof TRY_WALK) => {
    for (const [i, { options }] of steps.entries()) {
      const pick = (o: (typeof options)[number]) => page.getByRole("button", { name: o.label, exact: true }).click();
      const wrong = options.find((o) => !o.correct)!;
      await pick(wrong);
      await expect(page.getByText(wrong.feedback)).toBeVisible();
      await pick(options.find((o) => o.correct)!);
      await page.getByRole("button", { name: i + 1 < steps.length ? "Next question" : "Finish" }).click();
    }
  };
  await expect(page.getByRole("img", { name: /8 squares tall and 8 wide, with 2 cut away/ })).toBeVisible({
    timeout: 20_000,
  });
  await page.getByRole("button", { name: "Yes, they can" }).click();
  await go();

  const square = (i: number) => page.locator(`[data-square="${i}"]`);
  for (const [a, b] of [
    [1, 2],
    [4, 5],
    [8, 12],
    [9, 13],
    [3, 7],
    [10, 11],
  ])
    await drag(page, square(a), square(b));
  await expect(page.getByText("No more dominoes fit, and 2 squares are left.")).toBeVisible();
  await answer(TRY_WALK);
  await go();

  await square(1).click();
  await square(3).click();
  await square(4).click();
  await expect(page.getByRole("row", { name: "Light 1 15" })).toBeVisible();
  await expect(page.getByRole("row", { name: "Dark 1 17" })).toBeVisible();
  await answer(COLOR_WALK);
  await go();

  const card = (id: string) => page.getByRole("button", { name: REASON_STEPS.find((s) => s.id === id)!.says }).first();
  for (const id of ["pair", "same", "count", "no"]) await card(id).click();
  await page.getByRole("button", { name: "Check it" }).click();
  await expect(page.getByText("That settles it.")).toBeVisible();
  await go();

  await square(0).click();
  await square(35).click();
  await expect(page.getByText("That leaves 16 light and 18 dark")).toBeVisible();
  await square(7).click();
  await square(20).click();
  await expect(page.getByText("different colors, so 17 of each are left")).toBeVisible();
  await page.getByRole("button", { name: "Show me why" }).click();
  for (let i = 0; i < 2; i++) await page.getByRole("button", { name: "Next step" }).click();
  await expect(page.locator(".cbd-domino")).toHaveCount(17);
  await go();

  await answer(HANDS_WALK);
  await page.getByRole("button", { name: "What if Ana wanted 4?" }).click();
  const who = (i: number) => page.locator(`[data-who="${i}"]`);
  await place(page, joinUp([4, 3, 3, 3, 3])!, who);
  await expect(page.getByText("You found a way, so it can be done.")).toBeVisible();
  await go();

  for (const { name } of COLORS) await page.getByRole("button", { name: `One more ${name}` }).click();
  await expect(page.getByText("4 socks and still no pair.")).toBeVisible();
  await page.getByRole("button", { name: "One more red" }).click();
  await expect(page.getByText("That grab has a pair.")).toBeVisible();
  await answer(SOCKS_WALK);
  await go();
  await expect(page.getByText("Pigeonhole principle")).toBeVisible();
  await page.getByRole("button", { name: "3. Color it" }).click();
  await page.getByRole("button", { name: "New problem" }).click();
  await expect(page.getByText("Can dominoes cover this board?")).toBeVisible();
  await page.getByRole("button", { name: "Back to the tour" }).click();
  expect(seen.errors).toEqual([]);
});

test("a share link brings back the same problem, and says so when it can't", async ({ page }) => {
  const link = (problem: string) =>
    `${PRACTICE_SITE}/#/v/can-it-be-done?s=${lz.compressToEncodedURIComponent(JSON.stringify({ v: 1, p: { problem }, lock: ["*"] }))}`;
  for (const level of [1, 2, 3]) {
    const [p] = practice.generate({ seed: 9, level, count: 1, mode: "solve" });
    await page.goto(link(writeProblem(p)));
    const says =
      p.kind === "pairs"
        ? PAIR_STORIES[p.story].rule
        : p.kind === "grab"
          ? `0 of ${p.counts[0]} red`
          : "Can dominoes cover this board?";
    await expect(page.getByText(says)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("button", { name: "New problem" })).toHaveCount(0); // the link is locked
  }
  await page.goto(link('{"kind":"pairs","story":"hands","wants":[9]}'));
  await expect(page.getByText("This link's problem can't be used.")).toBeVisible();
});
