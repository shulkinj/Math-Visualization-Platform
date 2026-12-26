import { expect, test, type Page } from "@playwright/test";
import { CLASS_SITE } from "../playwright.config";
import { answer, api, giveHomework, makeClass, newStudent, problems, signInTeacher } from "./class";
import { watch } from "./watch";

const next = (page: Page) => page.getByRole("button", { name: "Next problem" }).click();
const saving = (page: Page) => page.locator(".saving");

test("a student scans a card, does homework, and gets extra practice", async ({ page, browser }) => {
  await signInTeacher(page);
  const c = await makeClass(page, "Scan", 1);
  const extra = { points: 1, accuracy: 50, cap: 2 };
  const id = await giveHomework(page, c.id, { extra, note: "Show me what you know" });

  const student = await (await browser.newContext()).newPage();
  const seen = watch(student);
  await student.goto(`${CLASS_SITE}/#/class?card=${c.cards[0].code}`);
  await expect(student.getByLabel("Your card's code")).toHaveValue(/^\w{4}-\w{4}-\w{4}$/);
  expect(student.url()).toBe(`${CLASS_SITE}/#/class`);
  await student.getByRole("button", { name: "Sign in" }).click();
  await expect(student.getByText("Seat 1")).toBeVisible();
  await student.getByRole("link", { name: "Start" }).click();
  await expect(student.getByText("Show me what you know")).toBeVisible();

  await answer(student, id, 0, false);
  await next(student);
  await answer(student, id, 1);
  await next(student);
  await answer(student, id, 2);
  await student.getByRole("button", { name: "Finish" }).click();
  await expect(student.getByText("2 of 3 right first time.")).toBeVisible();
  await student.getByRole("button", { name: "New practice set" }).click();
  await expect(student.getByText("Problem 1 of 3")).toBeVisible();
  await student.getByRole("link", { name: "← My homework" }).click();
  await expect(student.getByRole("heading", { name: "Finished" })).toBeVisible();
  await expect(student.getByRole("link", { name: "Carry on with extra practice" })).toBeVisible();

  const { sets } = await c.detail();
  expect(sets.find((s) => s.kind === "required")).toMatchObject({ done: 3, correct: 2, firstTry: 2 });
  // The code never goes in an address, where servers keep records.
  expect(seen.requests.filter((r) => r.includes(c.cards[0].code))).toEqual([]);
  expect(seen.errors).toEqual([]);
});

test("answers given offline are saved when the connection comes back", async ({ page, browser }) => {
  await signInTeacher(page);
  const c = await makeClass(page, "Offline", 1);
  const id = await giveHomework(page, c.id);
  const student = await newStudent(browser, c.cards[0].code);
  await student.getByRole("link", { name: "Start" }).click();
  await answer(student, id, 0);
  await expect(saving(student)).toHaveText("Saved");

  await student.context().setOffline(true);
  await next(student);
  await answer(student, id, 1);
  await expect(saving(student)).toHaveText("Not saved yet: keep this page open");
  await next(student);
  await answer(student, id, 2);
  expect((await c.detail()).sets[0].done).toBe(1);
  await student.context().setOffline(false);
  await expect(saving(student)).toHaveText("Saved");
  expect((await c.detail()).sets[0]).toMatchObject({ done: 3, answers: 3, correct: 3 });
});

test("closing the page straight after an answer loses nothing, and a lost reply counts nothing twice", async ({
  page,
  browser,
}) => {
  await signInTeacher(page);
  const c = await makeClass(page, "Closed page", 1);
  const id = await giveHomework(page, c.id);
  const student = await newStudent(browser, c.cards[0].code);
  await student.getByRole("link", { name: "Start" }).click();
  // The first answer arrives, but the reply is lost. The second never arrives.
  let n = 0;
  await student.context().route("**/deeds", async (route) => {
    if (n++ === 0) await route.fetch();
    await route.abort();
  });
  await answer(student, id, 0);
  await expect.poll(async () => (await c.detail()).sets[0].done).toBe(1);
  await next(student);
  await answer(student, id, 1, false);
  await student.close();
  expect((await c.detail()).sets[0].done).toBe(1);

  await student.context().unroute("**/deeds");
  const again = await student.context().newPage();
  await again.goto(`${CLASS_SITE}/#/class`);
  await again.getByRole("link", { name: "Carry on" }).click();
  await expect(again.getByText("Problem 3 of 3")).toBeVisible();
  expect((await c.detail()).sets[0]).toMatchObject({ done: 2, answers: 2, correct: 1 });
});

test("two devices at once count each problem once", async ({ page, browser }) => {
  await signInTeacher(page);
  const c = await makeClass(page, "Two devices", 1);
  const id = await giveHomework(page, c.id);
  const devices = await Promise.all([1, 2].map(() => newStudent(browser, c.cards[0].code)));
  for (const d of devices) await d.getByRole("link", { name: /Start|Carry on/ }).click();
  for (const d of devices) await problems(d, id);
  // One says right and the other wrong. Whichever arrives first is kept.
  await Promise.all([answer(devices[0], id, 0), answer(devices[1], id, 0, false)]);
  for (const d of devices) await expect(saving(d)).toHaveText("Saved");
  expect((await c.detail()).sets[0]).toMatchObject({ done: 1, answers: 1 });
  // The page that was told no loads the set again, so both show the same thing.
  const dots = (d: Page) =>
    d
      .locator(".set-player header")
      .locator("[aria-label], [class*=dot]")
      .evaluateAll((all) => all.map((x) => x.className));
  await expect.poll(async () => (await dots(devices[0])).join() === (await dots(devices[1])).join()).toBe(true);
});

test("a student who was signed out can sign in and carry on, and nobody else gets their work", async ({
  page,
  browser,
}) => {
  await signInTeacher(page);
  const c = await makeClass(page, "Signed out", 2);
  const id = await giveHomework(page, c.id);
  const student = await newStudent(browser, c.cards[0].code);
  const box = student.getByLabel("Your card's code");
  // Signed out before starting: signing in leads straight to the homework.
  await student.context().clearCookies();
  await student.getByRole("link", { name: "Start" }).click();
  await box.fill(c.cards[0].code);
  await student.getByRole("button", { name: "Sign in" }).click();
  await expect(student.getByText("Problem 1 of 3")).toBeVisible();

  // Signed out in the middle.
  await problems(student, id);
  await student.context().clearCookies();
  await answer(student, id, 0);
  await box.fill(c.cards[0].code);
  await student.getByRole("button", { name: "Sign in" }).click();
  await expect(saving(student)).toHaveText("Saved");
  await expect(box).toHaveCount(0);

  await student.context().clearCookies();
  await next(student);
  await answer(student, id, 1);
  await box.fill(c.cards[1].code); // somebody else sits down
  await student.getByRole("button", { name: "Sign in" }).click();
  await expect(student.getByText("Seat 2")).toBeVisible();
  const { sets, seats } = await c.detail();
  expect(sets.map((s) => [s.seat, s.done])).toEqual([[seats[0].id, 1]]);
  // The first student's answer is still waiting here for them.
  await student.getByRole("button", { name: "Not you? Sign out" }).click();
  await box.fill(c.cards[0].code);
  await student.getByRole("button", { name: "Sign in" }).click();
  await expect.poll(async () => (await c.detail()).sets.map((s) => s.done)).toEqual([2]);
});

test("signing out with unsaved work asks first", async ({ page, browser }) => {
  await signInTeacher(page);
  const c = await makeClass(page, "Unsaved", 1);
  const id = await giveHomework(page, c.id);
  const student = await newStudent(browser, c.cards[0].code);
  await student.getByRole("link", { name: "Start" }).click();
  await problems(student, id);
  await student.context().route("**/deeds", (route) => route.abort());
  await answer(student, id, 0);
  await student.getByRole("link", { name: "← My homework" }).click();
  await student.getByRole("button", { name: "Not you? Sign out" }).click();
  await expect(student.getByRole("alertdialog")).toContainText("1 answer isn't saved yet");
  await student.getByRole("button", { name: "Sign out anyway" }).click();
  await expect(student.getByRole("heading", { name: "Student sign-in" })).toBeVisible();

  // It waited on this computer for the same student.
  await student.context().unroute("**/deeds");
  await student.getByLabel("Your card's code").fill(c.cards[0].code);
  await student.getByRole("button", { name: "Sign in" }).click();
  await expect.poll(async () => (await c.detail()).sets[0].done).toBe(1);
});

test("a wrong code, a replaced card and a teacher's page all say no", async ({ page, browser }) => {
  await signInTeacher(page);
  const c = await makeClass(page, "Refused", 1);
  const student = await newStudent(browser, c.cards[0].code);
  await student.goto(`${CLASS_SITE}/#/teach`);
  await expect(student.getByRole("heading", { name: "This page is for teachers" })).toBeVisible();

  const { seats } = await c.detail();
  await api(page, `/api/teach/classes/${c.id}/cards`, { seats: [seats[0].id] });
  await student.goto(`${CLASS_SITE}/#/class`);
  await student.getByLabel("Your card's code").fill(c.cards[0].code);
  await student.getByRole("button", { name: "Sign in" }).click();
  await expect(student.getByRole("alert")).toBeVisible();
  await expect(student.getByRole("heading", { name: "To do" })).toHaveCount(0);
});
