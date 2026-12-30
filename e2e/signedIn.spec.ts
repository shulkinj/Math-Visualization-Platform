import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { CLASS_SITE } from "../playwright.config";
import type { StudentHome } from "../src/core/classApi";
import { api, giveHomework, makeClass, newStudent, signInTeacher, work } from "./class";
import { watch } from "./watch";

/** The whole site for someone signed in: what it shows them, and what it asks and doesn't ask. */
const links = JSON.parse(readFileSync(join(import.meta.dirname, "../src/core/frozenLinks.json"), "utf8")) as {
  id: string;
  plain: string;
}[];
const nav = (page: Page, name: string) => page.locator(".site-nav").getByRole("link", { name });
const next = (page: Page) => page.getByRole("group", { name: "Next step" });

/** Every request to the class server, as "GET /api/class/home", with anything that could say which page it's from. */
function asked(page: Page) {
  const all: string[] = [];
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (!/^\/(api|auth)\//.test(url.pathname)) return;
    const { referer = "" } = r.headers();
    const said = [url.search, r.postData(), referer.replace(`${CLASS_SITE}/`, "")].filter(Boolean);
    all.push([r.method(), url.pathname, ...said].join(" "));
  });
  return { all, take: () => all.splice(0) };
}

async function oneStudent(page: Page, browser: Browser, label: string) {
  await signInTeacher(page);
  const c = await makeClass(page, label, 2);
  const student = await newStudent(browser, c.cards[0].code);
  return { c, code: c.cards[0].code, student };
}
/** Answers problems of a practice set, right or not. */
async function click(page: Page, from: number, to: number) {
  for (let i = from; i <= to; i++) {
    await expect(page.getByText(`Problem ${i} of 6`)).toBeVisible();
    await page.getByRole("button", { name: "Reverses" }).click();
    await page.getByRole("button", { name: i < 6 ? "Next problem" : "Finish" }).click();
  }
}

test("a student goes round the whole site, and it asks one question that never says where they are", async ({
  page,
  browser,
}) => {
  const { c, student } = await oneStudent(page, browser, "Goes round");
  await giveHomework(page, c.id);
  const seen = watch(student);
  const { take } = asked(student);
  const question = ["GET /api/class/home"];

  for (const path of ["/", "/practice", "/?subject=algebra", "/practice?subject=algebra", "/practice/flip-quest"]) {
    await student.goto("about:blank");
    await student.goto(`${CLASS_SITE}/#${path}`);
    await expect(student.getByRole("banner")).toHaveText(/You're Seat 1/);
    await student.waitForLoadState("networkidle");
    expect(take(), path).toEqual(question);
  }
  // Going round without loading the page again asks nothing more.
  for (const name of ["Learn", "Play", "Practice"]) {
    await nav(student, name).click();
    await expect(student.getByRole("heading", { level: 1 })).toHaveText(name);
    await expect(nav(student, name)).toHaveAttribute("aria-current", "page");
  }
  await student.waitForLoadState("networkidle");
  expect(take()).toEqual([]);
  await nav(student, "My work").click();
  await expect(work(student)).toHaveCount(1);
  await student.goBack();
  await expect(student.getByRole("heading", { level: 1 })).toHaveText("Practice");
  expect(seen.errors).toEqual([]);
});

test("activities, shared links and games ask nothing, even when a student uses them", async ({ page, browser }) => {
  const { student } = await oneStudent(page, browser, "Asks nothing");
  const { take } = asked(student);
  for (const path of ["/v/flip-quest", `/v/flip-quest?s=${links.find((l) => l.id === "flip-quest")!.plain}`]) {
    await student.goto("about:blank");
    take();
    await student.goto(`${CLASS_SITE}/#${path}`);
    await expect(student.locator(".viewer h1")).toBeVisible();
    await expect(student.locator(".site-bar")).toHaveCount(path.includes("?s=") ? 0 : 1);
    // Trying things out isn't work, so it isn't sent.
    await student.locator(".viewer-body button").first().click();
    await student.waitForLoadState("networkidle");
    expect(take(), path).toEqual([]);
  }
  await student.goto("about:blank");
  await student.goto(`${CLASS_SITE}/#/play`);
  await expect(nav(student, "My work")).toBeVisible();
  await student.goto(`${CLASS_SITE}/#/solo/slope-snipers`);
  await student.getByRole("button", { name: "Play", exact: true }).click();
  await expect(student.getByRole("button", { name: "Leave game" })).toBeVisible();
  await student.waitForLoadState("networkidle");
  expect(take()).toEqual([]);
});

test("practice saves, carries on at the next problem on another device, and counts as done", async ({
  page,
  browser,
}) => {
  const { student, code } = await oneStudent(page, browser, "Carries on");
  const { take } = asked(student);
  await student.goto(`${CLASS_SITE}/#/practice`);
  await expect(student.getByText("Your teacher can see this")).toBeVisible();
  await student.goto(`${CLASS_SITE}/#/practice/flip-quest?level=2`);
  await expect(student.getByText("Saved as you go. Your teacher can see this.")).toBeVisible();
  take();
  await student.getByRole("button", { name: "Start" }).click();
  await click(student, 1, 2);
  await expect(student.locator(".saving")).toHaveText("Saved");
  // Each answer is sent, and nothing is asked again until a list is on the screen.
  expect(take().filter((r) => r.startsWith("GET"))).toEqual([]);

  const other = await newStudent(browser, code);
  await expect(next(other)).toContainText("You've done 2 of 6, and they're saved.");
  await expect(next(other)).toContainText("Flip Quest");
  await nav(other, "Learn").click();
  await other.locator('.subject-card[data-topic="Algebra"] .subject-open').click();
  await expect(other.locator(".unit-link", { hasText: "Flip Quest" })).toContainText("2 of 6 done");
  await next(other)
    .getByRole("link", { name: /Carry on/ })
    .click();
  await expect(other).toHaveURL(/level=2/);
  await click(other, 3, 6);
  await expect(other.getByRole("heading", { name: "Flip Quest: set finished" })).toBeVisible();
  await expect(other.getByText("Saved", { exact: true })).toBeVisible();
  await other.getByRole("button", { name: "New problems" }).click();
  await expect(other.getByText("Problem 1 of 6")).toBeVisible();
  // Loading the page again comes back to the set.
  await other.reload();
  await expect(other.getByText("Problem 1 of 6")).toBeVisible();
  // Nothing in that one was answered, so it's done, with nothing underway.
  await other.getByRole("link", { name: "← Practice" }).click();
  await nav(other, "Learn").click();
  await other.locator('.subject-card[data-topic="Algebra"] .subject-open').click();
  await expect(other.locator(".unit-link", { hasText: "Flip Quest" })).toHaveText(/Flip QuestDone$/);
  // The next one in the same subject, not the first of all.
  await expect(next(other)).toContainText("New for you.");
  await nav(other, "Learn").click();
  await expect(next(other)).toContainText("Solving Equations");
});

test("a new student gets the first activity with a practice set, and a subject without one looks like a visitor's", async ({
  page,
  browser,
}) => {
  const { c, student } = await oneStudent(page, browser, "New");
  await nav(student, "Learn").click();
  await expect(next(student)).toContainText("New for you.");
  const first = await next(student).textContent();
  await next(student).getByRole("button", { name: "Show another" }).click();
  await expect(next(student)).not.toHaveText(first!);
  await student.goto(`${CLASS_SITE}/#/?subject=calculus`);
  await expect(student.getByText("How many times is it perfectly flat?")).toBeVisible();
  await expect(next(student)).toHaveCount(0);

  // Homework comes first, and shows on the lists.
  await giveHomework(page, c.id, { title: "First one" });
  await student.goto(`${CLASS_SITE}/#/`);
  await student.reload();
  await expect(next(student)).toContainText(/^Due \w+\. 3 problems\. First one/);
  await expect(student.locator('.subject-card[data-topic="Algebra"]')).toContainText(/1 due \w+/);
  await student.locator('.subject-card[data-topic="Algebra"] .subject-open').click();
  await expect(student.locator(".unit-link", { hasText: "Flip Quest" })).toContainText(/Due \w+/);
  await next(student).getByRole("link", { name: "Start: First one" }).click();
  await expect(student.getByText("Problem 1 of 3")).toBeVisible();
});

test("when the class server can't be reached, Learn is the one a visitor sees", async ({ page, browser }) => {
  const { student } = await oneStudent(page, browser, "Unreachable");
  await student.context().route("**/api/class/home", (r) => r.abort());
  await student.goto(`${CLASS_SITE}/#/?subject=algebra`);
  await student.reload();
  await expect(student.getByText("without drawing it?")).toBeVisible();
  await expect(next(student)).toHaveCount(0);
  await expect(student.locator(".unit")).toHaveCount(4);
});

test("a visitor who opens a student's link chooses a level as usual, and nothing is sent", async ({ page }) => {
  const seen = watch(page);
  await page.goto(`${CLASS_SITE}/#/practice/flip-quest?level=2&start=1`);
  await expect(page.getByText("so this won't be saved")).toBeVisible();
  await page.waitForLoadState("networkidle");
  await seen.expectGuest(CLASS_SITE);
});

test("signing out from Learn leaves the page a visitor sees, in every tab", async ({ page, browser }) => {
  const { student } = await oneStudent(page, browser, "Signs out");
  const tab = await student.context().newPage();
  await tab.goto(`${CLASS_SITE}/#/practice`);
  await nav(student, "Learn").click();
  await expect(next(student)).toBeVisible();
  await expect(tab.getByRole("banner")).toHaveText(/Seat 1/);
  await student.getByRole("button", { name: "Not you? Sign out" }).click();
  for (const p of [student, tab]) {
    await expect(p.getByRole("link", { name: "Student sign-in" })).toBeVisible();
    await expect(nav(p, "My work")).toHaveCount(0);
    await expect(next(p)).toHaveCount(0);
  }
  expect(await student.context().cookies()).toEqual([]);
});

test("once the sign-in's time is up, pages contact nobody", async ({ page, browser }) => {
  const { student } = await oneStudent(page, browser, "Time is up");
  await student.goto(`${CLASS_SITE}/#/`);
  await expect(next(student)).toBeVisible();
  await student.evaluate(() => {
    document.cookie = `class-until=student.${Date.now() + 1500}; path=/; secure; samesite=lax`;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(next(student)).toHaveCount(0);
  await expect(student.getByRole("link", { name: "Student sign-in" })).toBeVisible();
  const { take } = asked(student);
  await student.goto(`${CLASS_SITE}/#/practice`);
  await student.reload();
  await expect(student.getByText("nothing is saved")).toBeVisible();
  await student.waitForLoadState("networkidle");
  expect(take()).toEqual([]);
});

test("a student signed out in the middle of practice signs in there and carries on", async ({ page, browser }) => {
  const { student, code } = await oneStudent(page, browser, "Middle");
  await student.goto(`${CLASS_SITE}/#/practice/flip-quest`);
  await student.getByRole("button", { name: "Start" }).click();
  await click(student, 1, 1);
  await expect(student.locator(".saving")).toHaveText("Saved");
  await student.context().clearCookies();
  await click(student, 2, 2);
  await student.getByLabel("Your card's code").fill(code);
  await student.getByRole("button", { name: "Sign in" }).click();
  await expect(student.locator(".saving")).toHaveText("Saved");
  await expect(student.getByText("Problem 3 of 6")).toBeVisible();
  const { progress } = await api<StudentHome>(student, "/api/class/home");
  expect(progress.underway).toMatchObject([{ done: 2 }]);

  // Signed out before starting: signing in there leads to the set as well.
  await student.context().clearCookies();
  await student.reload();
  await expect(student.getByText("so this won't be saved")).toBeVisible();
});

test("My work lists what's done with its result, and opens the work itself", async ({ page, browser }) => {
  const { c, student } = await oneStudent(page, browser, "Done list");
  await giveHomework(page, c.id, { count: 1 });
  await student.reload();
  await work(student).click();
  await student.getByRole("button", { name: "Reverses" }).click();
  await student.getByRole("button", { name: "Finish" }).click();
  await student.getByRole("link", { name: "Back to My work" }).click();
  await expect(student.getByText("Nothing due.")).toBeVisible();
  await expect(student.locator(".homework-list")).toContainText(/Homework 1Finished .*Done$/);
  await student.locator(".homework-list").getByRole("link", { name: "Homework 1" }).click();
  await expect(student.getByRole("row")).toHaveCount(2);
  await expect(student.getByText("Said the symbol reverses")).toBeVisible();
});

test("My classes says what's due next and what to look at", async ({ page, browser }) => {
  const { c, student } = await oneStudent(page, browser, "Card shows");
  await giveHomework(page, c.id, { title: "Coming up", count: 1 });
  await api(student, "/api/class/nickname", { nickname: "Card Comet" });
  await student.reload();
  await work(student).click();
  await student.getByRole("button", { name: "Reverses" }).click();
  await expect(student.locator(".saving")).toHaveText("Saved");
  await page.reload();
  const card = page.locator(".class-cards > li", { hasText: "Card shows" });
  await expect(card).toContainText("2 students");
  await expect(card).toContainText(/Coming up, due \w+/);
  await expect(card).toContainText("1 of 2 finished");
  await expect(card.getByRole("heading", { name: "1 thing to look at" })).toBeVisible();
  await card.getByRole("link", { name: "1 nickname to check" }).click();
  await expect(page.getByText("Card Comet")).toBeVisible();
});

test("on a phone the fourth section joins the bar at the bottom, and everything fits", async ({ page, browser }) => {
  const { c, student } = await oneStudent(page, browser, "Phone");
  await giveHomework(page, c.id);
  for (const [who, own] of [
    [student, "My work"],
    [page, "My classes"],
  ] as const) {
    await who.setViewportSize({ width: 390, height: 664 });
    for (const name of [own, "Learn", "Practice", "Play"]) {
      await nav(who, name).click();
      await expect(who.getByRole("heading", { level: 1 })).toHaveText(name);
      const box = (await nav(who, name).boundingBox())!;
      expect(box.y + box.height).toBeGreaterThan(655);
      expect(await who.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
      await expect(who.getByRole("button", { name: /Sign out/ })).toBeInViewport();
    }
  }
});
