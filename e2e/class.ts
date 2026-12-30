import { expect, type Browser, type Page } from "@playwright/test";
import { CLASS_SITE } from "../playwright.config";
import type { Card, ClassDetail, NewAssignment, StudentSet } from "../src/core/classApi";
import { answerFor, type Setting } from "../src/core/numberline";

export const TEACH = `${CLASS_SITE}/#/teach`;

const HOMEWORK = {
  ...{
    activity: "flip-quest",
    title: "Homework 1",
    note: "",
    settings: {},
    mode: null,
    level: 1,
    count: 3,
    points: 10,
  },
  ...{ late: "accept", sameForAll: false, extra: null, targets: [] },
};

/** Sends a request from a page, with its sign-in. */
export const api = <T>(page: Page, path: string, body?: unknown): Promise<T> =>
  page.evaluate(
    async ([path, body]) => {
      const reply = await fetch(path as string, {
        method: body === undefined ? "GET" : "POST",
        headers: { "x-class-mode": "1", "Content-Type": "application/json" },
        ...(body !== undefined && { body: JSON.stringify(body) }),
      });
      if (!reply.ok) throw new Error(`${path as string}: ${reply.status} ${await reply.text()}`);
      return reply.json();
    },
    [path, body],
  ) as Promise<T>;

export async function signInTeacher(page: Page) {
  await page.goto(`${CLASS_SITE}/auth/teacher?as=teacher@example.com`);
  await expect(page.getByRole("heading", { name: "My classes" })).toBeVisible();
}

/** A class with cards, made without clicking. Every test makes its own, because they all share one database. */
export async function makeClass(page: Page, label: string, count: number) {
  const { id } = await api<{ id: string }>(page, "/api/teach/classes", {
    label,
    gradebook: "done",
    yearEnd: Date.now() + 1e10,
  });
  const { cards } = await api<{ cards: Card[] }>(page, `/api/teach/classes/${id}/seats`, { count });
  const detail = () => api<ClassDetail>(page, `/api/teach/classes/${id}`);
  return { id, label, cards, detail };
}
export async function giveHomework(page: Page, classId: string, changes: Partial<NewAssignment> = {}) {
  const now = Date.now();
  const dates = { opensAt: now - 1e6, dueAt: now + 1e8 };
  await api(page, "/api/teach/assignments", { ...HOMEWORK, classes: [classId], ...dates, ...changes });
  return (await api<ClassDetail>(page, `/api/teach/classes/${classId}`)).assignments.at(-1)!.id;
}

/** A student on a computer of their own. */
export async function newStudent(browser: Browser, code: string) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await context.newPage();
  await page.goto(`${CLASS_SITE}/#/class`);
  await page.getByLabel("Your card's code").fill(code);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "To do" })).toBeVisible();
  return page;
}

/** The cards under To do. The box above them suggests one of the same, so a button's name isn't enough. */
export const work = (page: Page) => page.locator(".work-cards a");

/** The buttons of Flip Quest, the quickest activity to answer by clicking. */
const BUTTON = { same: "Stays the same", flip: "Reverses", equal: "Becomes =" };
/** Answers the problem on the screen. Each has one try, so a wrong answer moves on too. */
export async function answer(page: Page, assignment: string, n: number, right = true) {
  const set = await problems(page, assignment);
  const is = answerFor(set[n] as Setting)!;
  await page.getByRole("button", { name: BUTTON[right ? is : is === "same" ? "flip" : "same"] }).click();
  await expect(page.locator(".set-verdict")).toHaveText(right ? "Correct!" : "Not this time.");
}
/** From this page's own memory of the set if it's there, because the page may be offline. */
const seen = new WeakMap<Page, Record<string, unknown[]>>();
export async function problems(page: Page, assignment: string) {
  const known = seen.get(page) ?? {};
  known[assignment] ??= (
    await api<StudentSet>(page, `/api/class/assignments/${assignment}/set`, { kind: "required" })
  ).problems;
  seen.set(page, known);
  return known[assignment];
}
