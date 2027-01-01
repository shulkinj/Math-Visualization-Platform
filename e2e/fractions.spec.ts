import { expect, test } from "@playwright/test";
import { LOCAL_SITE } from "../playwright.config";

test("Fractions Explorer answers every click, even the same one twice", async ({ page }) => {
  await page.goto(`${LOCAL_SITE}/#/v/fractions-explorer`);
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByRole("tab", { name: "Simplify" }).click();
  await page.getByRole("button", { name: "2", exact: true }).first().click(); // 6/8
  const button = (name: string) => page.locator(".fx-moves").getByRole("button", { name, exact: true });
  const said = page.locator(".fx-caption > div");
  const loop = page.locator('.fx-scene rect[rx="9"]');
  /** Marks what's on the page now, so that a fresh copy of the same words can be told apart. */
  const mark = async () => {
    await said.evaluate((e) => e.setAttribute("data-old", ""));
    await loop.evaluateAll((all) => all.forEach((e) => e.setAttribute("data-old", "")));
  };

  await button("4s").click();
  await expect(said).toContainText("Groups of 4 don't fit");
  await mark();
  await button("4s").click();
  await expect(page.locator(".fx-caption > div:not([data-old])")).toContainText("Groups of 4 don't fit");
  await expect(loop).toHaveCount(2);
  await expect(page.locator('.fx-scene rect[rx="9"][data-old]')).toHaveCount(0);

  // A hint isn't hidden behind the refusal.
  await button("Hint").click();
  await expect(page.locator(".fx-hint")).toContainText("group the pieces");
  await expect(page.locator(".fx-feedback")).toHaveCount(0);
  await mark();
  await button("Hint").click();
  await expect(page.locator(".fx-caption > div:not([data-old]) .fx-hint")).toBeVisible();

  // While the bars move, the buttons are off and look it.
  await button("2").click();
  await expect(button("2")).toBeDisabled();
  await expect(button("2")).toHaveCSS("cursor", "default");
  await expect(button("2")).toHaveCSS("opacity", "0.4");
  await expect(button("2")).toBeEnabled({ timeout: 6000 });
  await expect(button("2")).toHaveCSS("opacity", "1");
});
