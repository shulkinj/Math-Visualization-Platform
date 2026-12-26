import { readdirSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { readXlsx } from "../src/classroom/sheets/testing";
import { CLASS_SITE } from "../playwright.config";
import { answer, giveHomework, makeClass, newStudent, signInTeacher, TEACH } from "./class";

/** Nothing else could contain these. */
const NAMES = ["Zyxquor Vlimbt", "Wokkanda Prüxe", "Jhbvnm O'Qwizzle"];
const SOUGHT = /Zyxquor|Vlimbt|Wokkanda|Pr(ü|%C3%BC|\\u00fc)xe|Jhbvnm|Qwizzle/i;

/** Everything the browser sends: addresses, headers and bodies. */
function listen(context: BrowserContext) {
  const sent: Promise<string>[] = [];
  context.on("request", (r) =>
    sent.push(r.allHeaders().then((h) => `${r.method()} ${r.url()} ${JSON.stringify(h)} ${r.postData() ?? ""}`)),
  );
  return async () => (await Promise.allSettled(sent)).map((s) => (s.status === "fulfilled" ? s.value : ""));
}
const everything = async (page: Page) =>
  (await page.title()) +
  (await page.content()) +
  (await page.locator("input, textarea").evaluateAll((all) => all.map((i) => (i as HTMLInputElement).value))).join();
const noNames = (page: Page) => expect.poll(() => everything(page)).not.toMatch(SOUGHT);

async function typeNames(page: Page, id: string) {
  await page.goto(`${TEACH}/class/${id}?tab=students`);
  await page.reload(); // The class was made behind this page's back.
  await page.getByLabel("Names, one on each line").fill(NAMES.join("\n"));
  await page.getByRole("button", { name: "Use these names" }).click();
  await expect(page.getByLabel("Name for seat 2")).toHaveValue(NAMES[1]);
}

test("names never leave the browser, whatever the teacher does", async ({ page, context, browser }) => {
  const sent = listen(context);
  await signInTeacher(page);
  const c = await makeClass(page, "Private Period", 3);
  const id = await giveHomework(page, c.id);
  const student = await newStudent(browser, c.cards[0].code);
  await student.getByRole("link", { name: "Start" }).click();
  await answer(student, id, 0, false);
  await expect(student.locator(".saving")).toHaveText("Saved");

  await typeNames(page, c.id);
  await page.getByLabel("Name for seat 3").fill("");
  await page.getByLabel("Name for seat 3").fill(NAMES[2]);
  await page.getByLabel("Name for seat 3").press("Enter");
  await page.getByRole("button", { name: "Sort by name" }).click();
  await expect.poll(async () => (await c.detail()).seats.map((s) => s.number)).toEqual([3, 2, 1]);
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved.")).toBeVisible();

  await page.goto(`${TEACH}/assign?class=${c.id}`);
  await page.getByText("Different work for some students").click();
  await page.getByLabel(NAMES[1], { exact: true }).check();
  await page.getByRole("button", { name: "Assign", exact: true }).click();
  await expect(page.getByRole("rowheader", { name: NAMES[0] })).toBeVisible();

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download Excel file" }).click();
  const book = readXlsx(readFileSync(await (await download).path()));
  expect(book.Homework.slice(3).map((r) => r.slice(0, 2))).toEqual([
    [3, NAMES[2]],
    [2, NAMES[1]],
    [1, NAMES[0]],
  ]);
  const csv = page.waitForEvent("download");
  await page.getByRole("button", { name: "Just homework, as CSV" }).click();
  expect(readFileSync(await (await csv).path(), "utf8")).toContain(NAMES[0]);
  await page.getByLabel("Include names").uncheck();
  const plain = page.waitForEvent("download");
  await page.getByRole("button", { name: "Just homework, as CSV" }).click();
  expect(readFileSync(await (await plain).path(), "utf8")).not.toMatch(SOUGHT);

  await page.getByRole("link", { name: /^Partly done/ }).click();
  await expect(page.getByRole("heading", { name: `${NAMES[0]}: Homework 1` })).toBeVisible();
  await page.getByRole("button", { name: "Excuse" }).click();
  await expect(page.getByRole("button", { name: "Don't excuse" })).toBeVisible();

  // New cards show the seat only, on the screen and on paper.
  await page.goto(`${TEACH}/class/${c.id}?tab=students`);
  await page.getByLabel("Choose seat 2").check();
  await page.getByRole("button", { name: "Replace this card" }).click();
  await expect(page.locator(".class-card")).toHaveCount(1);
  await noNames(page);
  await page.getByRole("button", { name: "I've printed them" }).click();
  await page.getByLabel("Choose seat 3").check();
  await page.getByRole("button", { name: "Delete 1 student" }).click();
  await expect(page.getByRole("alertdialog")).toContainText(NAMES[2]);
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByLabel("Name for seat 3")).toHaveCount(0);

  const requests = await sent();
  expect(requests.filter((r) => r.startsWith("POST")).length).toBeGreaterThan(8);
  expect(requests.filter((r) => SOUGHT.test(r))).toEqual([]);

  // Nor are they in the database. The class's own label is, which shows the search works.
  const files = readdirSync(tmpdir())
    .filter((d) => d.startsWith("class-dev-"))
    .flatMap((d) => readdirSync(join(tmpdir(), d), { recursive: true }).map((f) => join(tmpdir(), d, String(f))))
    .filter((f) => statSync(f, { throwIfNoEntry: false })?.isFile());
  const holding = (word: string) => files.filter((f) => readFileSync(f).includes(word));
  expect(holding("Private Period").length).toBeGreaterThan(0);
  for (const word of ["Zyxquor", "Wokkanda", "Jhbvnm"]) expect(holding(word)).toEqual([]);
});

test("names come back at sign-in and go at once when it ends", async ({ page, context }) => {
  await signInTeacher(page);
  const c = await makeClass(page, "Hiding", 3);
  await giveHomework(page, c.id);
  await typeNames(page, c.id);
  const table = `${TEACH}/class/${c.id}`;
  const shown = (p: Page) => expect(p.getByRole("rowheader", { name: NAMES[0] })).toBeVisible();

  // Signing out, then pressing Back.
  await page.goto(table);
  await shown(page);
  expect(await page.title()).not.toMatch(SOUGHT);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByText("Signed out of the pretend sign-in")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Teacher sign-in" })).toBeVisible();
  await noNames(page);

  // Signing in is all it takes to have them again.
  await signInTeacher(page);
  await page.goto(table);
  await shown(page);

  // Signing out in another tab.
  const other = await context.newPage();
  await other.goto(TEACH);
  await other.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Teacher sign-in" })).toBeVisible();
  await noNames(page);

  // The session running out, noticed when the teacher comes back to the tab.
  await signInTeacher(page);
  await page.goto(table);
  await shown(page);
  await context.clearCookies();
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByRole("heading", { name: "Teacher sign-in" })).toBeVisible();
  await noNames(page);
});

test("a computer that slept past the end of the session hides names before asking the server", async ({ page }) => {
  await page.clock.install();
  await signInTeacher(page);
  const c = await makeClass(page, "Asleep", 3);
  await giveHomework(page, c.id);
  await typeNames(page, c.id);
  await page.goto(`${TEACH}/class/${c.id}`);
  await expect(page.getByRole("rowheader", { name: NAMES[0] })).toBeVisible();
  await page.route("**/api/**", () => {}); // The server never answers.
  await page.clock.setSystemTime(Date.now() + 2 * 86_400_000);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await noNames(page);
});

test("the roster file is remembered, asks before a difference is settled, and is never overwritten silently", async ({
  page,
}) => {
  // A file in the browser's own private folder stands in for one the teacher chose. `asleep` is how Chrome starts.
  await page.addInitScript(() => {
    const file = async (name: string) => (await navigator.storage.getDirectory()).getFileHandle(name, { create: true });
    const asleep = () => sessionStorage.getItem("asleep") !== null;
    Object.assign(window, { showSaveFilePicker: () => file("class-roster.csv") });
    Object.assign(FileSystemHandle.prototype, {
      queryPermission: async () => (asleep() ? "prompt" : "granted"),
      requestPermission: async () => (sessionStorage.removeItem("asleep"), "granted"),
    });
  });
  const read = () =>
    page.evaluate(async () => {
      const h = await (await navigator.storage.getDirectory()).getFileHandle("class-roster.csv");
      return (await h.getFile()).text();
    });
  await signInTeacher(page);
  const c = await makeClass(page, "Roster", 3);
  await typeNames(page, c.id);
  await page.getByRole("button", { name: "Save a roster file" }).click();
  await expect(page.getByText("matching your roster file class-roster.csv")).toBeVisible();
  expect(await read()).toContain(`Roster,1,${NAMES[0]},${c.id}`);

  // A change here goes to the file too.
  await page.getByLabel("Name for seat 1").fill("Changed Here");
  await page.getByLabel("Name for seat 1").press("Enter");
  await expect.poll(read).toContain("Changed Here");

  // The file is edited in a spreadsheet while the page is closed.
  await page.evaluate(async () => {
    sessionStorage.setItem("asleep", "1");
    const h = await (await navigator.storage.getDirectory()).getFileHandle("class-roster.csv");
    const text = await (await h.getFile()).text();
    const out = await h.createWritable();
    await out.write(text.replace("Changed Here", "Changed In Excel"));
    await out.close();
  });
  await page.reload();
  await expect(page.getByLabel("Name for seat 1")).toHaveValue("Changed Here"); // this browser's copy, meanwhile
  await page.getByRole("button", { name: "Reconnect roster" }).click();
  await expect(page.getByRole("alert")).toContainText("1 name is different in class-roster.csv");
  expect(await read()).toContain("Changed In Excel");
  await page.getByRole("button", { name: "Use the file" }).click();
  await expect(page.getByLabel("Name for seat 1")).toHaveValue("Changed In Excel");

  await page.getByRole("button", { name: "Remove names from this browser" }).click();
  await expect(page.getByLabel("Name for seat 1")).toHaveValue("");
  await page.reload();
  await expect(page.getByLabel("Name for seat 1")).toHaveValue("");
  await expect(page.getByText("none yet")).toBeVisible();
  // The teacher's own file is theirs.
  expect(await read()).toContain("Changed In Excel");
  expect(page.url()).toContain(CLASS_SITE);
});
