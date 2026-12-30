import { expect, test } from "@playwright/test";
import { CLASS_SITE, LOCAL_SITE } from "../playwright.config";
import { watch } from "./watch";

const TEACH = `${CLASS_SITE}/#/teach`;

test("a teacher signs in and out", async ({ page, context }) => {
  const seen = watch(page);
  await page.goto(CLASS_SITE);
  await page.getByRole("link", { name: "Teacher sign-in" }).click();
  await page.getByRole("link", { name: "Sign in" }).click();
  await page.getByRole("link", { name: "Sign in as the teacher" }).click();
  await expect(page.getByRole("heading", { name: "My classes" })).toBeVisible();

  const cookie = (await context.cookies()).find((c) => c.httpOnly)!;
  expect(cookie).toMatchObject({ name: "__Host-class", httpOnly: true, secure: true, sameSite: "Lax", expires: -1 });
  // Scripts can't read the sign-in anywhere. The one thing kept is the approved nicknames, for games: other tests share
  // this teacher, so there may be some.
  const kept = await page.evaluate(() => ({ cookie: document.cookie, ...sessionStorage, ...localStorage }));
  expect(Object.keys(kept).filter((k) => k !== "mvp.nicknames")).toEqual(["cookie"]);
  // The one they can read says only that a teacher is signed in, and until when.
  expect(kept.cookie).toMatch(/^class-until=teacher\.\d+$/);
  expect(JSON.stringify(kept)).not.toContain(cookie.value);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByText("Signed out of the pretend sign-in")).toBeVisible();
  expect(await context.cookies()).toEqual([]);
  await page.goto(TEACH);
  await expect(page.getByRole("heading", { name: "Teacher sign-in" })).toBeVisible();
  expect(seen.errors).toEqual([]);
});

test("nobody else gets in", async ({ page, context }) => {
  await page.goto(`${CLASS_SITE}/auth/teacher?as=someone-else@example.com`);
  await expect(page.getByRole("alert")).toContainText("isn't on this site's list of teachers");
  await expect(page.getByRole("heading", { name: "My classes" })).toHaveCount(0);
  expect(await context.cookies()).toEqual([]);
});

test("a page left open notices when the session has ended", async ({ page, context }) => {
  await page.goto(`${CLASS_SITE}/auth/teacher?as=teacher@example.com`);
  await expect(page.getByRole("heading", { name: "My classes" })).toBeVisible();
  await context.clearCookies();
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByRole("heading", { name: "Teacher sign-in" })).toBeVisible();
});

test("a site without class mode says so", async ({ page }) => {
  await page.goto(`${LOCAL_SITE}/#/teach`);
  await expect(page.getByRole("heading", { name: "Class mode isn't available here" })).toBeVisible();
  await page.goto(`${LOCAL_SITE}/#/class`);
  await expect(page.getByRole("heading", { name: "Class mode isn't available here" })).toBeVisible();
});
