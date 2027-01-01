import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { practiceIds } from "../scripts/practice-list.mjs";
import { CLASS_SITE, LOCAL_SITE } from "../playwright.config";
import { watch } from "./watch";

/** Learn, Practice and Play: getting around, and practising without an account. */
const folder = (name: string) => join(import.meta.dirname, "../src", name);
const games = readdirSync(folder("games")).filter(
  (id) => !id.startsWith("_") && existsSync(join(folder("games"), id, "meta.ts")),
);
const links = JSON.parse(readFileSync(join(folder("core"), "frozenLinks.json"), "utf8")) as {
  id: string;
  plain: string;
}[];
const nav = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name, exact: true });
const card = (page: Page, to: string) => page.locator(`a.activity[href="#${to}"]`);

test("every practice set and game can be reached from its section, and a section opens on its first page", async ({
  page,
}) => {
  const seen = watch(page);
  await page.goto(`${LOCAL_SITE}/#/`);
  await expect(nav(page, "Learn")).toHaveAttribute("aria-current", "page");
  await page.getByRole("link", { name: /^Algebra/ }).click();

  await nav(page, "Practice").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Practice");
  const found = new Set<string>();
  for (const subject of ["Arithmetic", "Algebra", "Geometry", "Logic"]) {
    await nav(page, "Practice").click();
    await page.getByRole("heading", { name: subject, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(subject);
    const all = page.getByRole("button", { name: "Open all" });
    if (await all.isVisible()) await all.click();
    for (const c of await page.locator("a.activity").all()) {
      await expect(c).toContainText(/\d levels?.*Start/);
      found.add((await c.getAttribute("href"))!.replace("#/practice/", ""));
    }
  }
  expect([...found].sort()).toEqual([...practiceIds()].sort());

  await nav(page, "Play").click();
  await expect(nav(page, "Play")).toHaveAttribute("aria-current", "page");
  // Its filters are kinds of games, so the subject stays behind. One card and one button for each game.
  await expect(page.getByRole("button", { name: /^(Algebra|Calculus)/ })).toHaveCount(0);
  await expect(page.locator("a.activity")).toHaveCount(games.length);
  for (const id of games) await expect(card(page, `/game/${id}`)).toContainText(/min\s*Play$/);
  await page.getByRole("link", { name: "Privacy" }).click();
  await expect(page.getByRole("heading", { name: "Privacy" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await seen.expectGuest(LOCAL_SITE);
});

test("the moon in the corner leads home from everywhere", async ({ page }) => {
  for (const path of ["/practice", "/play", "/v/flip-quest", "/privacy"]) {
    await page.goto(`${LOCAL_SITE}/#${path}`);
    await page.getByRole("link", { name: "Home", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Learn" })).toBeVisible();
  }
});

test("the way back leads to the same spot in the list, and a section opens at its top", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 500 });
  await page.goto(`${LOCAL_SITE}/#/?subject=calculus`);
  await card(page, "/v/function-explorer").scrollIntoViewIfNeeded();
  const spot = () => page.evaluate(() => window.scrollY);
  await expect.poll(spot).toBeGreaterThan(200);
  const before = await spot();
  await card(page, "/v/function-explorer").click();
  await page.getByRole("link", { name: "← Learn" }).click();
  await expect(card(page, "/v/function-explorer")).toBeInViewport();
  expect(Math.abs((await spot()) - before)).toBeLessThan(5);
  await nav(page, "Practice").click();
  await expect.poll(spot).toBe(0);
});

test("an activity leads to its practice and back, and a teacher's link has nothing around it", async ({ page }) => {
  await page.goto(`${LOCAL_SITE}/#/v/flip-quest`);
  await page.getByRole("link", { name: "Practice this" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Flip Quest");
  await expect(nav(page, "Practice")).toHaveAttribute("aria-current", "page");
  await page.getByRole("link", { name: "See the idea" }).click();
  await expect(page.locator(".viewer h1")).toHaveText("Flip Quest");
  await page.goto(`${LOCAL_SITE}/#/v/function-explorer`);
  await expect(page.locator(".viewer h1")).toBeVisible();
  await expect(page.getByRole("link", { name: "Practice this" })).toHaveCount(0); // it has none

  await page.goto(`${LOCAL_SITE}/#/v/flip-quest?s=${links.find((l) => l.id === "flip-quest")!.plain}`);
  await expect(page.locator(".viewer h1")).toBeVisible();
  await expect(page.locator(".site-bar")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Practice this" })).toHaveCount(0);
});

for (const signedIn of [false, true])
  test(`a guest ${signedIn ? "in a teacher's browser " : ""}finishes a set, and nothing is sent or kept`, async ({
    page,
  }) => {
    if (signedIn) {
      await page.goto(`${CLASS_SITE}/auth/teacher?as=teacher@example.com`);
      await expect(page.getByRole("heading", { name: "My classes" })).toBeVisible();
    }
    await page.goto("about:blank");
    const seen = watch(page);
    const kept = () =>
      page.evaluate(() => JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage)]));
    await page.goto(`${CLASS_SITE}/#/practice/flip-quest`);
    await expect(page.getByText("so this won't be saved")).toBeVisible();
    const before = await kept();
    await page.getByRole("button", { name: /Multiply and divide/ }).click();
    await expect(page).toHaveURL(/level=2/);
    await page.getByRole("button", { name: "Start" }).click();
    // Everything it needs is here now, so from the first answer on there's no reason for any request.
    await expect(page.getByText("Problem 1 of 6")).toBeVisible();
    await page.waitForLoadState("networkidle");
    const loaded = seen.requests.length;
    for (let i = 1; i <= 6; i++) {
      await expect(page.getByText(`Problem ${i} of 6`)).toBeVisible();
      await expect(page.getByText("Practicing as a guest: not saved")).toBeVisible();
      await page.getByRole("button", { name: "Reverses" }).click();
      await page.getByRole("button", { name: i < 6 ? "Next problem" : "Finish" }).click();
    }
    await expect(page.getByRole("heading", { name: "Flip Quest: set finished" })).toBeVisible();
    await expect(page.getByText("Practicing as a guest: not saved")).toBeVisible();
    expect(seen.requests.length).toBe(loaded);
    expect(await kept()).toBe(before);
    await page.getByRole("button", { name: "New problems" }).click();
    await expect(page.getByText("Problem 1 of 6")).toBeVisible();
    await seen.expectGuest(CLASS_SITE);
  });

test("a link can name how to practice and the level, and a wrong one is ignored", async ({ page }) => {
  const chosen = page.locator('.practice-setup [aria-pressed="true"]');
  await page.goto(`${LOCAL_SITE}/#/practice/solving-equations?mode=spot&level=3`);
  await expect(chosen).toHaveText([/^Spot the mistake/, /x on both sides/]);
  await page.goto(`${LOCAL_SITE}/#/practice/solving-equations?mode=zzz&level=99`);
  await expect(chosen).toHaveText([/^Explore/, /One step/]);
  await page.goto(`${LOCAL_SITE}/#/practice/function-explorer`);
  await expect(page.getByText("has no practice sets yet")).toBeVisible();
});

test("a code can be typed on the Play page, and a wrong one says so", async ({ page }) => {
  await page.goto(`${LOCAL_SITE}/#/play`);
  await page.getByLabel("Type the code on the board").fill("ab");
  await page.getByRole("button", { name: "Join" }).click();
  await expect(page.getByRole("alert")).toHaveText(/Codes are 4 letters/);
  await page.getByLabel("Type the code on the board").fill("bcdf");
  await page.getByRole("button", { name: "Join" }).click();
  await expect(page).toHaveURL(/#\/play\/BCDF$/);
  await expect(page.getByRole("alert")).toBeVisible();
});

test("both ways to sign in are on every section and activity", async ({ page }) => {
  for (const path of ["/", "/practice", "/play", "/privacy", "/v/flip-quest", "/practice/flip-quest"]) {
    await page.goto(`${CLASS_SITE}/#${path}`);
    await expect(page.locator(".site-bar").getByRole("link", { name: "Student sign-in" })).toBeVisible();
    await expect(page.locator(".site-bar").getByRole("link", { name: "Teacher sign-in" })).toBeVisible();
  }
});

test("when the game server is off, the message is where the teacher is looking", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 660 });
  await page.routeWebSocket(/\/relay\//, (socket) => socket.close());
  await page.goto(`${LOCAL_SITE}/#/host/slope-snipers`);
  await page.getByRole("button", { name: "Open the room" }).click();
  await expect(page.getByRole("alert")).toContainText("Can't reach the game server");
  await expect(page.getByRole("alert")).toBeInViewport({ ratio: 0.9 });
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 664 }, hasTouch: true });
  test("the sections are at the bottom, everything fits, and sign-in is under an activity's options", async ({
    page,
  }) => {
    await page.goto(`${CLASS_SITE}/#/`);
    for (const [name, path] of [
      ["Play", "/play"],
      ["Practice", "/practice"],
      ["Learn", "/"],
    ]) {
      await nav(page, name).click();
      await expect(page).toHaveURL(new RegExp(`#${path}$`));
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
      const box = (await nav(page, name).boundingBox())!;
      expect(box.y + box.height).toBeGreaterThan(655);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    }
    // The last link on the page isn't stuck behind the bar.
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight + 1e4));
    await page.getByRole("link", { name: "Privacy" }).click();
    await expect(page.getByRole("heading", { name: "Privacy" })).toBeVisible();

    await page.goto(`${CLASS_SITE}/#/v/flip-quest`);
    await page.getByRole("button", { name: "Options", exact: true }).click();
    await expect(page.locator(".side-panel").getByRole("link", { name: "Student sign-in" })).toBeVisible();
  });
});
