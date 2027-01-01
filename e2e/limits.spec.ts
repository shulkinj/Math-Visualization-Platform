import { expect, test, type Locator, type Page } from "@playwright/test";
import lz from "lz-string";
import { PRACTICE_SITE } from "../playwright.config";

import { watch } from "./watch";

/** At the end of what an activity can do, pressing a control says why. It's never counted as an answer. */
const note = (page: Page) => page.locator(".why-note");

/** Presses something switched off, and checks that it explains itself on the screen. */
async function says(page: Page, button: Locator, text: string | RegExp) {
  await expect(button).toHaveAttribute("aria-disabled", "true");
  // Nothing can be pressed while something moves.
  await expect(button).not.toHaveAttribute("disabled", { timeout: 15_000 });
  // Playwright waits for a button to be usable, and this one isn't.
  await button.click({ force: true });
  await expect(note(page)).toHaveText(text);
  const box = (await note(page).boundingBox())!;
  const { width, height } = page.viewportSize()!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width);
  expect(box.y + box.height).toBeLessThanOrEqual(height);
}
const practice = async (page: Page, id: string, level: number, more = "") => {
  await page.goto(`${PRACTICE_SITE}/#/dev/practice/${id}?level=${level}&count=2&seed=1${more}`);
  await expect(page.locator(".set-player")).toBeVisible({ timeout: 20_000 });
};
const learn = async (page: Page, id: string, params: Record<string, unknown> = {}) => {
  await page.goto(
    `${PRACTICE_SITE}/#/v/${id}?s=${lz.compressToEncodedURIComponent(JSON.stringify({ v: 1, p: params }))}`,
  );
  await expect(page.locator(".viewer-body")).toBeVisible({ timeout: 20_000 });
};

for (const [name, viewport] of [
  ["a Chromebook", { width: 1366, height: 768 }],
  ["a phone", { width: 390, height: 844 }],
] as const)
  test(`Fractions says why pieces can't be split any smaller, and doesn't count it, on ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const seen = watch(page);
    await practice(page, "fractions-explorer", 5);
    await page.getByRole("button", { name: "Skip" }).click();
    const row = page.locator(".fx-move-row").first();
    const split = (k: number) => row.getByRole("button", { name: String(k), exact: true });
    for (let i = 0; i < 5 && (await split(2).getAttribute("aria-disabled")) === null; i++) {
      await split(2).click();
      await expect(page.getByRole("button", { name: "Hint" })).toBeEnabled({ timeout: 10_000 });
    }
    const moves = await page.locator(".fx-score").textContent();
    await says(page, split(2), /too small to see.*Press Undo/);
    await page.screenshot({ path: `node_modules/.tmp/limit-${viewport.width}.png` });
    await expect(page.locator(".set-verdict")).toBeEmpty();
    expect(await page.locator(".fx-score").textContent()).toBe(moves);
    // Gone at the next press, and the problem goes on.
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(note(page)).toHaveCount(0);
    expect(seen.errors).toEqual([]);
  });

test("the keyboard gets the same answer", async ({ page }) => {
  await practice(page, "signs-wanted", 1);
  await page.getByRole("button", { name: "Check my signs" }).focus();
  await page.keyboard.press("Enter");
  await expect(note(page)).toHaveText("Put a sign in every circle first.");
  await expect(page.locator(".set-verdict")).toBeEmpty();
  await expect(page.getByRole("button", { name: "Check my signs" })).toBeFocused();
});

for (const [id, button, text] of [
  ["odd-sum-out", "Check my answers", "Finish every group first."],
  ["crossed-facts", "Check my numbers", "Put a number in every square first."],
  ["knight-errands", "Check my route", "Click the circle it should land on first."],
  ["are-you-sure", "Check my answer", "There's something left to fill in first."],
] as const)
  test(`${id} says what's missing before it can be checked`, async ({ page }) => {
    await practice(page, id, 1);
    await says(page, page.getByRole("button", { name: button }), text);
    await expect(page.locator(".set-verdict")).toBeEmpty();
  });

test("Knight Errands answers a click on a square with no circle", async ({ page }) => {
  await practice(page, "knight-errands", 1);
  await page.locator(".kn-square:not(:has(button))").first().click();
  await expect(page.getByText("The knight only lands on the circles.")).toBeVisible();
});

test("Opposites and Are You Sure? explain the ends of their dials", async ({ page }) => {
  await learn(page, "opposites-reciprocals");
  await says(page, page.getByRole("button", { name: "Jump!" }), "Choose a jump first: left or right.");
  await learn(page, "are-you-sure", { part: "odds" });
  const first = page.getByRole("group", { name: "First number" });
  for (let i = 0; i < 2; i++) await first.getByRole("button", { name: "2 less" }).click();
  await says(page, first.getByRole("button", { name: "2 less" }), /^1 is the smallest/);
});

test("a tile that's used up says so, by mouse and by keyboard", async ({ page }) => {
  await learn(page, "tile-rectangles", { a: 1, b: 2, c: 1 });
  const tile = (left: number) => page.getByRole("button", { name: `Add a x squared tile (${left} left)` });
  await tile(1).focus();
  await page.keyboard.press("Enter");
  await expect(tile(0)).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(note(page)).toHaveText("Every x² tile is on the board already.");
  await page.keyboard.press("Escape");
  await expect(note(page)).toHaveCount(0);
  await says(page, tile(0), "Every x² tile is on the board already.");
});
