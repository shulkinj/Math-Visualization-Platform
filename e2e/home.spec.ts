import { expect, test, type Page } from "@playwright/test";
import { LOCAL_SITE } from "../playwright.config";
import { watch } from "./watch";

const card = (page: Page, id: string) => page.locator(`a.activity[href="#/v/${id}"]`);
const picture = (page: Page, id: string) => card(page, id).locator("svg");

test("activities can be narrowed by topic and search, and stay that way on coming back", async ({ page }) => {
  const seen = watch(page);
  await page.goto(`${LOCAL_SITE}/#/`);
  await page.getByRole("button", { name: /^Algebra/ }).click();
  await expect(card(page, "how-many-answers")).toBeHidden();
  await page.getByRole("searchbox").fill("number line");
  await expect(card(page, "tile-rectangles")).toBeHidden();
  await card(page, "sign-flip").click();
  await expect(page.locator(".viewer h1")).toBeVisible();
  await page.goBack();
  await expect(card(page, "sign-flip")).toBeVisible();
  await expect(card(page, "tile-rectangles")).toBeHidden();

  await page.getByRole("searchbox").fill("nothing like this");
  await expect(page.getByRole("status")).toHaveText(/No activities found in Algebra/);
  await page.getByRole("button", { name: "Show all" }).click();
  await expect(card(page, "how-many-answers")).toBeVisible();
  expect(seen.errors).toEqual([]);
});

test("a picture plays once when it's seen, rests, and plays again under the mouse", async ({ page }) => {
  await page.goto(`${LOCAL_SITE}/#/`);
  const last = picture(page, "function-explorer");
  const now = () => last.innerHTML();
  const first = await now();
  await page.waitForTimeout(500);
  expect(await now()).toBe(first); // it's still below the screen
  await last.scrollIntoViewIfNeeded();
  await expect.poll(now).not.toBe(first);
  await page.waitForTimeout(5500);
  const rest = await now();
  await page.waitForTimeout(500);
  expect(await now()).toBe(rest);
  await card(page, "function-explorer").hover();
  await expect.poll(now).not.toBe(rest);
});

test.describe("with reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("pictures keep still, on their last frame", async ({ page }) => {
    await page.goto(`${LOCAL_SITE}/#/`);
    const svg = picture(page, "how-many-answers");
    await expect(svg).toContainText("21");
    const before = await svg.innerHTML();
    await card(page, "how-many-answers").hover();
    await page.waitForTimeout(500);
    expect(await svg.innerHTML()).toBe(before);
  });
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 664 }, hasTouch: true });
  test("it fits, and pictures play after reloading part-way down", async ({ page }) => {
    await page.goto(`${LOCAL_SITE}/#/`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    const svg = picture(page, "how-many-answers");
    await svg.scrollIntoViewIfNeeded();
    await page.reload();
    await expect(svg.getByText("11")).toHaveCSS("opacity", "1", { timeout: 8000 });
  });
});
