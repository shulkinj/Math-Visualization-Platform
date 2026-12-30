import { expect, test, type Page } from "@playwright/test";
import { LOCAL_SITE } from "../playwright.config";
import { watch } from "./watch";

const open = (page: Page, choices = "") => page.goto(`${LOCAL_SITE}/${choices}#/`);
const canvas = (page: Page) => page.locator(".sky canvas");
const picture = (page: Page) => canvas(page).evaluate((c: HTMLCanvasElement) => c.toDataURL());
/** The hidden link on the hill. */
const secret = (page: Page) => page.getByRole("link", { name: /on Wikipedia/ });

const SCENES = ["hopf", "belt", "tesseract", "cell24", "mobius", "klein", "tree", "mandelbrot", "pendulum", "caustic", "parabola", "lorenz"];
for (const scene of SCENES)
  test(`${scene} draws, moves, pauses and plays`, async ({ page }) => {
    const seen = watch(page);
    await open(page, `?scene=${scene}`);
    await expect(canvas(page)).toHaveAttribute("data-scene", scene);
    await expect.poll(() => picture(page).then((p) => p.length)).toBeGreaterThan(5000);
    const first = await picture(page);
    await expect.poll(() => picture(page)).not.toBe(first);
    await expect(secret(page)).toHaveAttribute("href", /^https:\/\/en\.wikipedia\.org\/wiki\/\S+$/);
    await page.getByRole("button", { name: /^Pause the background/ }).click();
    if (scene !== "mandelbrot") {
      await page.waitForTimeout(300);
      const rest = await picture(page);
      await page.waitForTimeout(300);
      expect(await picture(page)).toBe(rest);
    }
    await page.getByRole("button", { name: /^Play the background/ }).click();
    const again = await picture(page);
    await expect.poll(() => picture(page)).not.toBe(again);
    expect(seen.errors).toEqual([]);
  });

test("each topic takes turns with its own animations, and other pages have none", async ({ page }) => {
  await open(page);
  const go = (name: string) => page.getByRole("link", { name }).click();
  const seen = new Set<string>();
  for (let i = 0; i < 3; i++) {
    await page.locator('a.subject-open[href="#/?subject=calculus"]').click();
    // The first page's own animation can be one of these three, so wait for the subject to choose.
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Calculus");
    await page.waitForTimeout(200);
    await expect(canvas(page)).toHaveAttribute("data-scene", /^(lorenz|caustic|pendulum)$/);
    seen.add((await canvas(page).getAttribute("data-scene"))!);
    await go("← All subjects");
  }
  expect(seen.size).toBe(3);
  await page.locator('a.subject-open[href="#/?subject=arithmetic"]').click();
  await page.locator('a.unit-link[href="#/v/how-many-answers"]').click();
  await expect(page.locator(".viewer h1")).toBeVisible();
  await expect(canvas(page)).toHaveCount(0);
  await page.goBack();
  await expect(canvas(page)).toBeVisible();
});

for (const [size, width, height] of [["computer", 1366, 768], ["phone", 390, 664]] as const)
    test(`on a ${size}, the hidden link can be pressed, and names the animation`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await open(page, "?scene=klein");
      await expect(secret(page)).toHaveAccessibleName(/^Klein bottle/);
      const name = secret(page).locator("text");
      await expect(name).toHaveCSS("opacity", "0");
      await secret(page).locator(".reach").hover(); // fails if something covers it
      await expect(name).toHaveCSS("opacity", "1");
      const box = (await secret(page).locator(".reach").boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThan(40);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      if (size === "phone") expect((await page.locator("a.subject-open svg").first().boundingBox())!.y).toBeLessThan(height - 60);
    });

test("topics stay one above the other on a wide screen, with nothing covering the cards", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await open(page, "?scene=klein");
  await page.getByRole("searchbox").fill("e");
  await expect(page.locator("a.activity").first()).toBeVisible();
  const [a, b] = await Promise.all(["Arithmetic", "Algebra"].map((name) => page.locator(`section[data-topic="${name}"]`).first().boundingBox()));
  expect(b!.y).toBeGreaterThanOrEqual(a!.y + a!.height);
  for (const card of await page.locator("a.activity").all()) await card.hover(); // fails if something covers it
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1920);
});

test.describe("with reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("it's a still picture, even when scrolling", async ({ page }) => {
    await open(page, "?scene=lorenz");
    await page.waitForTimeout(1800);
    const before = await picture(page);
    expect(before.length).toBeGreaterThan(5000);
    await page.evaluate(() => window.scrollTo(0, 500));
    await page.waitForTimeout(500);
    expect(await picture(page)).toBe(before);
    await expect(page.getByRole("button", { name: /background/ })).toHaveCount(0);
    await expect(secret(page)).toBeVisible();
  });
});
