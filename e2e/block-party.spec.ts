import { expect, test } from "@playwright/test";
import { PRACTICE_SITE } from "../playwright.config";
import { watch } from "./watch";

for (const [name, viewport] of [
  ["a laptop", { width: 1280, height: 720 }],
  ["a phone", { width: 390, height: 664 }],
] as const)
  // prettier-ignore
  test.describe(`Block Party on ${name}`, () => {
    test.use({ viewport });
    test("plans a route, looks ahead, changes its mind and runs it", async ({ page }) => {
      const seen = watch(page);
      await page.goto(`${PRACTICE_SITE}/#/solo/block-party`);
      await expect(page.getByRole("heading", { name: "Block Party: play on your own" })).toBeVisible();
      await expect(page.getByText("How many bots")).toHaveCount(0);
      await page.getByRole("button", { name: "Start", exact: true }).click();

      const blue = page.getByRole("button", { name: /^Blue/ });
      const run = page.getByRole("button", { name: "Run", exact: true });
      await expect(blue).toHaveAccessibleName(/no route yet/);
      await expect(run).toBeDisabled();
      const rolls = page.getByRole("button", { name: /^Roll/ });
      const way = (await rolls.evaluateAll((all) => all.filter((b) => !(b as HTMLButtonElement).disabled).map((b) => b.getAttribute("aria-label")!)))[0]; // prettier-ignore
      await page.getByRole("button", { name: way }).click();
      const move = way.replace("Roll ", "");
      await expect(blue).toHaveAccessibleName(new RegExp(`${move}$`));

      // A wait goes in before it, and undo takes it out again.
      await page.getByRole("button", { name: "Back a turn" }).click();
      await page.getByRole("button", { name: "Wait", exact: true }).click();
      await expect(blue).toHaveAccessibleName(new RegExp(`wait, ${move}$`));
      await page.getByRole("button", { name: "Undo" }).click();
      await expect(blue).toHaveAccessibleName(new RegExp(`: ${move}$`));

      await run.click();
      await expect(page.getByText("Rolling…")).toBeVisible();
      await expect(page.getByText(/^(Bump on turn 1|No bumps, but nobody is home yet)/)).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
      expect(seen.errors).toEqual([]);
    });
  });
