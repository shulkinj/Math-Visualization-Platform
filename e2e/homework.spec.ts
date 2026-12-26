import { expect, test } from "@playwright/test";
import { CLASS_SITE } from "../playwright.config";
import { answer, giveHomework, makeClass, newStudent, signInTeacher, TEACH } from "./class";
import { watch } from "./watch";

test("a teacher makes a class, assigns an activity and sees the result", async ({ page, browser }) => {
  const seen = watch(page);
  await signInTeacher(page);
  const add = page.getByRole("button", { name: "Add a class" });
  await expect(add.or(page.getByLabel("Number of students"))).toBeVisible();
  if (await add.isVisible()) await add.click();
  await page.getByLabel(/^Class/).fill("Whole story");
  await page.getByLabel("Number of students").fill("2");
  await page.getByRole("button", { name: "Make the class and its cards" }).click();
  await expect(page.locator(".class-card")).toHaveCount(2);
  const code = (await page.locator(".class-card-code").first().textContent())!;
  await page.getByRole("button", { name: "I've printed them" }).click();

  await page.goto(`${CLASS_SITE}/#/v/flip-quest`);
  await page.getByRole("link", { name: "Assign to a class" }).click();
  await expect(page.getByLabel("Activity")).toHaveValue("flip-quest");
  await page.getByLabel("Whole story", { exact: true }).check();
  await page.getByLabel("Problems", { exact: true }).fill("1");
  await page.getByRole("button", { name: "Try it yourself" }).click();
  await expect(page.getByText("Preview: nothing is saved")).toBeVisible();
  await page.getByRole("button", { name: "← Stop trying it" }).click();
  await expect(page.getByLabel("Problems", { exact: true })).toHaveValue("1");
  await page.getByRole("button", { name: "Assign", exact: true }).click();
  await expect(page.getByRole("link", { name: "Not started" })).toHaveCount(2);

  const student = await newStudent(browser, code);
  await student.getByRole("link", { name: "Start" }).click();
  const id = student.url().split("/a/")[1];
  await answer(student, id, 0);
  await expect(student.locator(".saving")).toHaveText("Saved");

  await page.getByRole("button", { name: "Refresh" }).click();
  await page.getByRole("link", { name: "Done", exact: true }).click();
  await expect(page.getByText("1 of 1 right, 1 of them first time.")).toBeVisible();
  // What a student has started can't change under them.
  await page.goBack();
  await page.getByRole("link", { name: /^Flip Quest/ }).click();
  await expect(page.getByLabel("Problems", { exact: true })).toBeDisabled();
  await page.getByLabel("Title").fill("Renamed");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("link", { name: "Renamed" })).toBeVisible();
  expect(seen.errors).toEqual([]);
});

test("a teacher can excuse, extend, change a score and give a fresh start", async ({ page, browser }) => {
  await signInTeacher(page);
  const c = await makeClass(page, "Changes", 1);
  const now = Date.now();
  const id = await giveHomework(page, c.id, { count: 1, opensAt: now - 2e6, dueAt: now - 1e6, late: "close" });
  const student = await newStudent(browser, c.cards[0].code);
  await expect(student.getByText(/^Closed/)).toBeVisible();
  await expect(student.getByRole("link", { name: "Start" })).toHaveCount(0);

  await page.goto(`${TEACH}/class/${c.id}`);
  await page.getByRole("link", { name: "Missing" }).click();
  await page.getByRole("button", { name: "Excuse" }).click();
  await expect(page.getByText("Excused", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Don't excuse" }).click();
  await expect(page.getByText("Missing", { exact: true })).toBeVisible();
  const later = new Date(now + 86_400_000 - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  await page.getByLabel("Due date for this student").fill(later);
  await page.getByRole("button", { name: "Change the date" }).click();
  await expect(page.getByText("Not started", { exact: true })).toBeVisible();

  await student.reload();
  await student.getByRole("link", { name: "Start" }).click();
  await answer(student, id, 0, false);
  await expect(student.locator(".saving")).toHaveText("Saved");
  await page.reload();
  await expect(page.getByText("Done", { exact: true })).toBeVisible(); // An extended date is never late.
  await page.getByRole("spinbutton").fill("7.5");
  await page.getByRole("button", { name: "Use this score" }).click();
  await expect(page.getByText("7.5 of 10 points.")).toBeVisible();
  await page.getByRole("button", { name: "Use the calculated score" }).click();
  await expect(page.getByRole("button", { name: "Use the calculated score" })).toHaveCount(0);

  await page.getByRole("button", { name: "Let them start over" }).click();
  await page.getByRole("button", { name: "Give a fresh set" }).click();
  await expect(page.getByText("Not started", { exact: true })).toBeVisible();
  await expect(page.getByText("Wrong", { exact: true })).toBeVisible(); // The earlier work is still there.
  await student.goto(`${CLASS_SITE}/#/class`);
  await student.reload();
  await student.getByRole("link", { name: "Start" }).click();
  await expect(student.getByText("Problem 1 of 1")).toBeVisible();
});

test("deleting a class signs its students out for good", async ({ page, browser }) => {
  await signInTeacher(page);
  const c = await makeClass(page, "Going away", 1);
  const student = await newStudent(browser, c.cards[0].code);
  await page.goto(`${TEACH}/class/${c.id}?tab=settings`);
  await page.getByRole("button", { name: "Delete Going away" }).click();
  await page.getByRole("button", { name: "Delete the class" }).click();
  await expect(page.getByRole("heading", { name: "Your classes" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Going away" })).toHaveCount(0);
  await student.reload();
  await student.getByLabel("Your card's code").fill(c.cards[0].code);
  await student.getByRole("button", { name: "Sign in" }).click();
  await expect(student.getByRole("alert")).toBeVisible();
});
