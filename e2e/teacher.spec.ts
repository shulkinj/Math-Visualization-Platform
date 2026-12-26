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
  await expect(page.getByRole("heading", { name: "Your classes" })).toBeVisible();

  const [cookie] = await context.cookies();
  expect(cookie).toMatchObject({ name: "__Host-class", httpOnly: true, secure: true, sameSite: "Lax", expires: -1 });
  expect(await page.evaluate(() => [document.cookie, localStorage.length, sessionStorage.length])).toEqual(["", 0, 0]);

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
  await expect(page.getByRole("heading", { name: "Your classes" })).toHaveCount(0);
  expect(await context.cookies()).toEqual([]);
});

test("a page left open notices when the session has ended", async ({ page, context }) => {
  await page.goto(`${CLASS_SITE}/auth/teacher?as=teacher@example.com`);
  await expect(page.getByRole("heading", { name: "Your classes" })).toBeVisible();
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
