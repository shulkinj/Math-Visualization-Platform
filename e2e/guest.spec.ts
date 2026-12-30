import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type BrowserContext } from "@playwright/test";
import { CLASS_SITE, LOCAL_SITE } from "../playwright.config";
import { watch } from "./watch";

/** Guest use is permanent. These hold on every site, and whether or not the browser is signed in to class mode. */
const links = JSON.parse(readFileSync(join(import.meta.dirname, "../src/core/frozenLinks.json"), "utf8")) as {
  id: string;
  plain: string;
  changed: string;
}[];

/** Activities added since those links were made. They're found by themselves, so guests can always open every one. */
const folder = join(import.meta.dirname, "../src/visualizations");
const newer = readdirSync(folder).filter(
  (id) => !id.startsWith("_") && existsSync(join(folder, id, "index.tsx")) && !links.some((l) => l.id === id),
);

const signIn = async (context: BrowserContext) => {
  const page = await context.newPage();
  await page.goto(`${CLASS_SITE}/auth/teacher?as=teacher@example.com`);
  await expect(page.getByRole("heading", { name: "My classes" })).toBeVisible();
  await page.close();
};

for (const { name, site, signedIn } of [
  { name: "on Cloudflare", site: CLASS_SITE, signedIn: false },
  { name: "on Cloudflare, signed in as a teacher", site: CLASS_SITE, signedIn: true },
  { name: "on a site without class mode", site: LOCAL_SITE, signedIn: false },
])
  test.describe(`a guest ${name}`, () => {
    test.beforeEach(async ({ context }) => {
      if (signedIn) await signIn(context);
    });
    test.afterEach(async ({ context }) => {
      expect(await context.cookies()).toHaveLength(signedIn ? 2 : 0);
    });

    test("can browse the gallery", async ({ page }) => {
      const seen = watch(page);
      await page.goto(`${site}/#/`);
      // Everything is in one of the subjects.
      const subjects = await page
        .locator("a.subject-open")
        .evaluateAll((all) => all.map((a) => a.getAttribute("href")!));
      const found = new Set<string>();
      for (const href of subjects) {
        await page.goto(`${site}/${href}`);
        await expect(page.locator(".unit").first()).toBeVisible();
        const inside = page.locator(".unit a");
        for (const to of await inside.evaluateAll((all) => all.map((a) => a.getAttribute("href")!))) found.add(to);
      }
      for (const id of [...links.map((l) => l.id), ...newer]) expect([...found]).toContain(`#/v/${id}`);
      await page.waitForLoadState("networkidle");
      await seen.expectGuest(site);
    });

    for (const { id, plain, changed } of links)
      test(`can open ${id}, by itself and from links already sent`, async ({ page }) => {
        const seen = watch(page);
        for (const path of [`#/v/${id}`, `#/v/${id}?s=${plain}`, `#/v/${id}?s=${changed}`]) {
          await page.goto(`${site}/${path}`);
          await page.reload();
          await expect(page.locator(".viewer h1")).toBeVisible();
          if (path.includes(changed)) await expect(page.locator(".viewer-prompt")).toHaveText("Try it");
          // Teachers get sharing; students don't.
          await expect(page.getByText("Share with students").first()).toBeVisible({ visible: !path.includes("?s=") });
          await page.waitForLoadState("networkidle");
        }
        await seen.expectGuest(site);
      });

    for (const id of newer)
      test(`can open ${id}, a newer activity`, async ({ page }) => {
        const seen = watch(page);
        await page.goto(`${site}/#/v/${id}`);
        await expect(page.locator(".viewer h1")).toBeVisible();
        await page.waitForLoadState("networkidle");
        await seen.expectGuest(site);
      });

    test("can host and join a game with a nickname", async ({ page, context }) => {
      const teacher = watch(page);
      await page.goto(`${site}/#/host/slope-snipers`);
      await page.getByRole("button", { name: "Open the room" }).click();
      const code = page.locator("text=/^[A-Z]{4}$/").first();
      await expect(code).toBeVisible();

      const phone = await context.newPage();
      const student = watch(phone);
      await phone.goto(`${site}/#/play/${await code.textContent()}`);
      const nickname = phone
        .getByRole("button")
        .filter({ hasText: /^[A-Z][a-z]+ [A-Z][a-z]+$/ })
        .first();
      const chosen = (await nickname.textContent())!;
      await nickname.click();
      await expect(page.getByText(chosen).first()).toBeVisible();
      await teacher.expectGuest(site);
      await student.expectGuest(site);
    });

    test("can play alone", async ({ page }) => {
      const seen = watch(page);
      await page.goto(`${site}/#/solo/slope-snipers`);
      await page.getByRole("button", { name: "Play", exact: true }).click();
      await expect(page.getByRole("button", { name: "Leave game" })).toBeVisible();
      await page.waitForLoadState("networkidle");
      await seen.expectGuest(site);
    });
  });

test("the page for trying practice sets isn't on the published site", async ({ page }) => {
  await page.goto(`${CLASS_SITE}/#/dev/practice`);
  await expect(page.getByText("That page doesn't exist.")).toBeVisible();
});

test("these tests would notice a guest page using the class server", async ({ page }) => {
  const seen = watch(page);
  await page.goto(CLASS_SITE);
  await page.evaluate(() => fetch("/api/session"));
  await expect(seen.expectGuest(CLASS_SITE)).rejects.toThrow();
});
