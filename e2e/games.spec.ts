import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { LOCAL_SITE } from "../playwright.config";
import { watch } from "./watch";

/** One card, one page and one button for each game, played alone, with others, and with others and bots. */
const folder = join(import.meta.dirname, "../src/games");
const games = readdirSync(folder).filter((id) => !id.startsWith("_") && existsSync(join(folder, id, "meta.ts")));
const way = (page: Page, name: "On your own" | "With your class") => page.getByRole("radio", { name });
/** One person and a puzzle, so there are no bots to choose when playing alone. */
const PUZZLES = ["block-party"];
const go = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

test("Play has kinds of games for filters, and its search finds the math", async ({ page }) => {
  await page.goto(`${LOCAL_SITE}/#/play`);
  const filters = page.getByRole("group", { name: "Kind of game" });
  await filters.getByRole("button", { name: /^Bluffing/ }).click();
  await expect(page.locator("a.activity")).toHaveCount(1);
  await expect(page.locator("a.activity")).toContainText("Fake Equivalents");
  // A game's second kind counts too.
  await filters.getByRole("button", { name: /^Deduction/ }).click();
  await expect(page.locator("a.activity")).toContainText("Slope Snipers");
  await filters.getByRole("button", { name: /^All/ }).click();
  await page.getByRole("searchbox").fill("linear inequalities");
  await expect(page.locator("a.activity")).toHaveCount(1);
  await expect(page.locator("a.activity")).toContainText("Half-Plane Land Grab");

  // Neither the filter nor the search follows you to Learn.
  await page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name: "Learn", exact: true }).click();
  await expect(page.getByRole("searchbox")).toHaveValue("");
});

for (const id of games)
  test(`${id} has one page, and its button is in view on a Chromebook and a phone`, async ({ page }) => {
    const seen = watch(page);
    await page.goto(`${LOCAL_SITE}/#/play`);
    for (const size of [
      { width: 1366, height: 650 },
      { width: 375, height: 667 },
    ]) {
      await page.setViewportSize(size);
      await page.goto(`${LOCAL_SITE}/#/play`);
      await page.locator(`a.activity[href="#/game/${id}"]`).click();
      await expect(way(page, "With your class")).toBeInViewport();
      await way(page, "On your own").check();
      await expect(go(page, "Play")).toBeInViewport({ ratio: 1 });
      // The switch works by keyboard, and the options stay.
      const bots = page.getByRole("slider", { name: "Bots to play against" });
      if (PUZZLES.includes(id)) await expect(bots).toHaveCount(0);
      else await bots.fill("2");
      await way(page, "On your own").press("ArrowRight");
      await expect(way(page, "With your class")).toBeChecked();
      await expect(go(page, "Open the room")).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole("slider", { name: "Add bots" })).toHaveValue("0");
      await way(page, "With your class").press("ArrowLeft");
      if (PUZZLES.includes(id)) await expect(bots).toHaveCount(0);
      else await expect(bots).toHaveValue("2");
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    }
    const before = seen.requests.length;
    await go(page, "Play").click();
    await expect(go(page, "Leave game")).toBeVisible();
    await page.waitForTimeout(1500);
    expect(seen.requests.slice(before).filter((r) => r.startsWith("ws"))).toEqual([]);
    await go(page, "Leave game").click();
    await go(page, "Yes, leave").click();
    await expect(way(page, "On your own")).toBeChecked();
    await page.getByRole("link", { name: "← Play" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Play" })).toBeVisible();
    await seen.expectGuest(LOCAL_SITE);
  });

test("every old link still opens", async ({ page }) => {
  for (const id of games) {
    await page.goto(`${LOCAL_SITE}/#/host/${id}`);
    await expect(way(page, "With your class")).toBeChecked();
    await page.goto(`${LOCAL_SITE}/#/solo/${id}`);
    await expect(way(page, "On your own")).toBeChecked();
  }
  for (const old of ["host", "solo"]) {
    await page.goto(`${LOCAL_SITE}/#/${old}`);
    await expect(page.getByRole("heading", { level: 1, name: "Play" })).toBeVisible();
  }
  await page.goto(`${LOCAL_SITE}/#/game/no-such-game`);
  await expect(page.getByText('No game called "no-such-game"')).toBeVisible();
});

test("one student and two bots can play Slope Snipers in a room", async ({ page, context }) => {
  await page.goto(`${LOCAL_SITE}/#/host/slope-snipers`);
  await page.getByRole("slider", { name: "Add bots" }).fill("2");
  await go(page, "Open the room").click();
  const code = await page.locator("text=/^[A-Z]{4}$/").first().textContent();
  await expect(go(page, "Start")).toBeDisabled();
  const phone = await context.newPage();
  await phone.goto(`${LOCAL_SITE}/#/play/${code}`);
  await phone
    .getByRole("button")
    .filter({ hasText: /^[A-Z][a-z]+ [A-Z][a-z]+$/ })
    .first()
    .click();
  await expect(page.getByText("Everyone plays on one board, with 2 bots.")).toBeVisible();
  await go(page, "Start").click();
  // The bots have read the briefing. The student hasn't.
  await expect(page.getByText("2 of 3 captains ready")).toBeVisible();
  await go(page, "Skip the briefing for everyone").click();
  await expect(page.getByText(/ Bot$/).first()).toBeVisible();
  // Refreshing the board keeps the room, whichever page it's opened from.
  await page.reload();
  await page.getByRole("button", { name: "Go back to it" }).click();
  await expect(page.getByText(/ Bot$/).first()).toBeVisible();
});
