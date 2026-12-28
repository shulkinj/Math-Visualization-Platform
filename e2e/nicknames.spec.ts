import { expect, test } from "@playwright/test";
import { CLASS_SITE } from "../playwright.config";
import { api, makeClass, newStudent, signInTeacher, TEACH } from "./class";
import { watch } from "./watch";

test("a nickname shows on the student's page and in a game only once the teacher approves it", async ({
  page,
  context,
  browser,
}) => {
  await signInTeacher(page);
  const c = await makeClass(page, "Nicknames", 2);
  const student = await newStudent(browser, c.cards[0].code);
  const box = student.getByRole("textbox", { name: "Nickname" });
  await box.fill("sh1t");
  await student.getByRole("button", { name: "Ask my teacher" }).click();
  await expect(student.getByRole("alert")).toHaveText("Please choose a different name.");
  await box.fill("Nova Star");
  await student.getByRole("button", { name: "Ask my teacher" }).click();
  await expect(student.getByText("Nova Star is waiting for your teacher")).toBeVisible();
  await expect(student.getByRole("banner")).toHaveText(/You're Seat 1/);

  // Not in a game yet.
  const host = await context.newPage();
  const teacher = watch(host);
  await host.goto(`${CLASS_SITE}/#/host/slope-snipers`);
  await host.getByRole("button", { name: "Open the room" }).click();
  const code = (await host.locator("text=/^[A-Z]{4}$/").first().textContent())!;
  const early = await student.context().newPage();
  await early.goto(`${CLASS_SITE}/#/play/${code}`);
  await expect(early.getByRole("heading", { name: "What should we call you?" })).toBeVisible();
  await expect(early.getByText(/Nova/)).toHaveCount(0);
  await early.close();

  await page.goto(TEACH);
  await page.reload();
  await page
    .getByRole("listitem")
    .filter({ hasText: "Nicknames" })
    .getByRole("link", { name: "1 nickname to check" })
    .click();
  await page.getByRole("button", { name: "Approve Nova Star" }).click();
  await expect(page.getByRole("region", { name: "Nicknames to check" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Take back Nova Star" })).toBeVisible();

  await student.reload();
  await expect(student.getByRole("banner")).toHaveText(/You're Nova Star, Seat 1/);
  // Into the room that was already open. Neither side of the game asks the class server anything.
  const game = await student.context().newPage();
  const player = watch(game);
  await game.goto(`${CLASS_SITE}/#/play/${code}`);
  await game.getByRole("button", { name: "Play as Nova Star" }).click();
  await expect(game.getByRole("heading", { name: "You're in, Nova Star!" })).toBeVisible();
  await expect(host.getByText("Nova Star").first()).toBeVisible();
  await player.expectGuest(CLASS_SITE);
  await teacher.expectGuest(CLASS_SITE);

  // Taken back, and nothing left behind for the next person.
  await page.getByRole("button", { name: "Take back Nova Star" }).click();
  await expect(page.getByRole("button", { name: "Take back Nova Star" })).toHaveCount(0);
  await student.reload();
  await expect(student.getByText("Your teacher said no to that nickname")).toBeVisible();
  const kept = () => student.evaluate(() => localStorage.getItem("mvp.nickname"));
  expect(await kept()).toBeNull();
});

test("signing out leaves no nickname for the next student", async ({ page, browser }) => {
  await signInTeacher(page);
  const c = await makeClass(page, "Next student", 1);
  const student = await newStudent(browser, c.cards[0].code);
  await api(student, "/api/class/nickname", { nickname: "Comet" });
  const { seats } = await c.detail();
  const answers = [{ seat: seats[0].id, nickname: "Comet", decision: "approve" }];
  await api(page, `/api/teach/classes/${c.id}/nicknames`, { answers });
  await student.reload();
  await expect(student.getByRole("banner")).toHaveText(/You're Comet/);
  const kept = () => student.evaluate(() => localStorage.getItem("mvp.nickname"));
  expect(await kept()).toContain("Comet");
  await student.getByRole("button", { name: "Not you? Sign out" }).click();
  await expect(student.getByRole("heading", { name: "Student sign-in" })).toBeVisible();
  await expect.poll(kept).toBeNull();
});
