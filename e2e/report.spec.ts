import { expect, test } from "@playwright/test";
import { CLASS_SITE, LOCAL_SITE } from "../playwright.config";
import { listed } from "./reportLists";
import { watch } from "./watch";

test("anyone can report a bug, starting from the activity they were on", async ({ page }) => {
  const seen = watch(page);
  await page.goto(`${CLASS_SITE}/#/practice/flip-quest`);
  await page.locator(".site-footer").getByRole("link", { name: "Report a bug" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Report a bug" })).toBeVisible();
  await expect(page.getByLabel("Where is the problem?")).toHaveValue("practice");
  await expect(page.getByLabel("Which practice set?")).toHaveValue("flip-quest");
  await page.waitForLoadState("networkidle");
  await seen.expectGuest(CLASS_SITE); // opening the page sends nothing

  await page.getByLabel("What went wrong?").fill("The button does nothing");
  const sent = page.waitForRequest("**/api/report");
  await page.getByRole("button", { name: "Send report" }).click();
  expect((await sent).postDataJSON()).toEqual({
    section: "practice",
    item: "flip-quest",
    comment: "The button does nothing",
  });
  await expect(page.getByText("Your report was sent")).toBeFocused();
  expect(seen.errors).toEqual([]);
});

test("the menus have every lesson, practice set and game, and Other", async ({ page }) => {
  await page.goto(`${CLASS_SITE}/#/report`);
  const where = page.getByLabel("Where is the problem?");
  for (const [section, label, ids] of listed()) {
    await where.selectOption(section);
    const values = await page
      .getByLabel(label)
      .locator("option:not([disabled])")
      .evaluateAll((all) => all.map((o) => (o as HTMLOptionElement).value));
    expect(values.sort()).toEqual([...ids, "other"].sort());
  }
  await where.selectOption("other");
  await expect(page.getByRole("combobox")).toHaveCount(1);
  await page.getByLabel("What went wrong?").fill("The home page");
  const sent = page.waitForRequest("**/api/report");
  await page.getByRole("button", { name: "Send report" }).click();
  expect((await sent).postDataJSON()).toMatchObject({ section: "other", item: null });
  await expect(page.getByText("Your report was sent")).toBeVisible();
});

test("a copy of the site without a server says so, and keeps the comment", async ({ page }) => {
  await page.goto(`${LOCAL_SITE}/#/report`);
  await page.getByLabel("Where is the problem?").selectOption("other");
  await page.getByLabel("What went wrong?").fill("Something");
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByRole("alert")).toContainText("can't take reports");
  await expect(page.getByLabel("What went wrong?")).toHaveValue("Something");
});
