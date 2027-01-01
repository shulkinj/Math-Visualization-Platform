import { expect, test, type Page } from "@playwright/test";
import { LOCAL_SITE } from "../playwright.config";
import { watch } from "./watch";

/** Learn and Practice: the subjects, the units that fold inside one, Filters and search. */
const open = (page: Page, path = "/") => page.goto(`${LOCAL_SITE}/#${path}`);
const card = (page: Page, to: string) => page.locator(`a.activity[href="#${to}"]`);
const subject = (page: Page, name: string) =>
  page.locator(".subject-card").filter({ has: page.getByRole("heading", { name, exact: true }) });
const unit = (page: Page, name: string) => page.locator("h2").getByRole("button", { name: new RegExp(`^${name}`) });
const filters = (page: Page) => page.getByRole("button", { name: /^Filters/ });
const choice = (page: Page, name: string) =>
  page.getByRole("group", { name: "Subject" }).getByRole("button", { name: new RegExp(`^${name}`) });
const names = (page: Page, css: string) => page.locator(css).allInnerTexts();
const spot = (page: Page) => page.evaluate(() => Math.round(window.scrollY));

const SUBJECTS = ["Arithmetic", "Algebra", "Geometry", "Linear Algebra", "Calculus", "Logic"];
const SIZES = [
  { name: "a Chromebook", viewport: { width: 1366, height: 768 }, hasTouch: false },
  { name: "a phone", viewport: { width: 390, height: 664 }, hasTouch: true },
];
/** The part of the screen between the bars. */
const clear = (page: Page) =>
  page.evaluate(() => {
    const line = document.querySelector(".subject-line")!.getBoundingClientRect();
    const nav = document.querySelector(".site-nav")!.getBoundingClientRect();
    return { top: line.bottom, bottom: nav.top > innerHeight / 2 ? nav.top : innerHeight };
  });

test("subjects, units and activities are in teaching order", async ({ page }) => {
  await open(page);
  expect(await names(page, ".subject-card h2")).toEqual(SUBJECTS);
  expect(await names(page, ".subject-card:first-child .subject-units a")).toEqual([
    "Fractions",
    "Negatives & inverses",
    "Order of operations",
    "Number puzzles",
  ]);
  await subject(page, "Algebra").getByRole("heading").click();
  await expect(page.locator(".unit-link").first()).toBeVisible();
  // The pictures have words in them too.
  const titles = page.locator(".unit-link").evaluateAll((all) => all.map((a) => a.lastChild!.textContent));
  expect(await titles).toEqual([
    "How Do You See It?",
    "Solving Equations",
    "Why Does the Sign Flip?",
    "Flip Quest",
    "Solving Inequalities",
    "Tile Rectangles",
  ]);
});

test("the first page has a card for each subject, and Practice only those with a practice set", async ({ page }) => {
  await open(page);
  await expect(subject(page, "Arithmetic")).toContainText("6 activities");
  await expect(subject(page, "Calculus")).toContainText("1 activity");
  await expect(filters(page)).toHaveCount(0);
  await expect(page.locator("a.activity")).toHaveCount(0);
  const tops = await page.locator(".subject-card").evaluateAll((all) => all.map((c) => c.getBoundingClientRect().top));
  expect(new Set(tops.slice(0, 3)).size).toBe(1); // three across
  expect(tops[3]).toBeGreaterThan(tops[0]);
  await open(page, "/practice");
  expect(await names(page, ".subject-card h2")).toEqual(["Arithmetic", "Algebra", "Geometry", "Logic"]);
});

for (const { name, viewport, hasTouch } of SIZES)
  test.describe(`on ${name}`, () => {
    test.use({ viewport, hasTouch });

    test("each unit's button opens it below the line, with its first card on the screen", async ({ page }) => {
      test.setTimeout(90_000);
      for (const path of ["/", "/practice"]) {
        await open(page, path);
        const links = await page
          .locator(".subject-units a")
          .evaluateAll((all) => all.map((a) => a.getAttribute("href")!));
        expect(links.length).toBeGreaterThan(4);
        for (const href of links) {
          await open(page, path);
          await page.locator(`.subject-units a[href="${href}"]`).click();
          const button = page.locator(`#unit-${href.split("unit=")[1]}`);
          await expect(button).toBeFocused();
          await expect(button).toHaveAttribute("aria-expanded", "true");
          const { top, bottom } = await clear(page);
          const box = (await button.boundingBox())!;
          expect(box.y, href).toBeGreaterThanOrEqual(top);
          expect(box.y, href).toBeLessThan(top + 24);
          const first = (await page.locator(".unit", { has: button }).locator("a.activity").first().boundingBox())!;
          expect(first.y + first.height, href).toBeLessThanOrEqual(bottom);
          await expect(page.locator(".subject-line span")).toHaveText(await page.locator("h1").innerText());
        }
      }
    });

    test("the first thing to do is all on the screen, and a guess leads on without being marked or sent", async ({
      page,
    }) => {
      const seen = watch(page);
      const box = page.locator(".first-thing");
      const fits = async () => {
        const { top, bottom } = await clear(page);
        const at = (await box.boundingBox())!;
        expect(at.y).toBeGreaterThanOrEqual(top);
        expect(at.y + at.height).toBeLessThanOrEqual(bottom);
      };
      for (const name of SUBJECTS) {
        await open(page);
        await subject(page, name).getByRole("heading").click();
        await expect(box.getByRole("button")).toHaveCount(3);
        await fits();
        await expect(page.getByRole("link", { name: "Find out", exact: true })).toHaveCount(0);
        await page.waitForLoadState("networkidle");
        const before = seen.requests.length;
        for (const i of [0, 2]) {
          await box.getByRole("button").nth(i).click();
          await expect(box.getByRole("button").nth(i)).toHaveAttribute("aria-pressed", "true");
          await expect(box.locator('[aria-pressed="true"]')).toHaveCount(1);
          await fits();
        }
        expect(seen.requests.length).toBe(before);
        await page.getByRole("link", { name: "Find out", exact: true }).click();
        await expect(page.locator(".viewer h1")).toBeVisible();
      }
      for (const [name, first] of [
        ["arithmetic", "fractions-explorer"],
        ["algebra", "solving-equations"],
        ["logic", "are-you-sure"],
      ]) {
        await open(page, `/practice?subject=${name}`);
        await expect(box).toContainText("Start here");
        await fits();
        await expect(box.getByRole("link")).toHaveAttribute("href", `#/practice/${first}`);
      }
      await seen.expectGuest(LOCAL_SITE);
    });
  });

test("which units start open is the same on Learn and on Practice", async ({ page }) => {
  for (const [name, start] of [
    ["arithmetic", "false"],
    ["algebra", "false"],
    ["logic", "true"],
  ])
    for (const path of ["/", "/practice"]) {
      await open(page, path);
      await page.reload(); // forget what was open
      await open(page, `${path}?subject=${name}`);
      const states = await page.locator(".unit h2 button").evaluateAll((all) => all.map((b) => b.ariaExpanded));
      expect(states.length).toBeGreaterThan(1);
      expect(new Set(states), `${path} ${name}`).toEqual(new Set([start]));
    }
  for (const name of ["linear-algebra", "calculus"]) {
    await open(page, `/?subject=${name}`);
    await expect(page.locator(".unit h2 button")).toHaveAttribute("aria-expanded", "true");
  }
});

test("opening a unit never closes another, and one button opens or closes them all", async ({ page }) => {
  await open(page, "/?subject=algebra&unit=equations");
  await unit(page, "Inequalities").click();
  await expect(unit(page, "Equations")).toHaveAttribute("aria-expanded", "true");
  await expect(card(page, "/v/flip-quest")).toBeVisible();
  // Three across, and one card by itself is the same size.
  const width = async (to: string) => (await card(page, to).boundingBox())!.width;
  expect(await width("/v/solving-equations")).toBeCloseTo(await width("/v/flip-quest"), 0);
  await page.getByRole("button", { name: "Open all" }).click();
  await expect(page.locator("a.activity")).toHaveCount(6);
  await expect(page.locator(".unit-link")).toHaveCount(0);
  await page.getByRole("button", { name: "Close all" }).click();
  await expect(page.locator("a.activity")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Open all" })).toBeVisible();
});

test("the line names the subject only once the title is out of sight", async ({ page }) => {
  await open(page, "/?subject=arithmetic");
  const line = page.locator(".subject-line");
  await expect(line).toHaveText("← All subjects");
  await page.getByRole("button", { name: "Open all" }).click();
  await page.mouse.wheel(0, 700);
  await expect(line).toContainText("Arithmetic");
  await expect(line).toBeInViewport();
  await page.mouse.wheel(0, -2000);
  await expect(line).toHaveText("← All subjects");
  await line.getByRole("link").click();
  await expect(page.locator(".subject-card")).toHaveCount(SUBJECTS.length);
});

test("going back from an activity returns to the same spot, with the same units open", async ({ page }) => {
  await open(page, "/?subject=arithmetic");
  await unit(page, "Fractions").click();
  await unit(page, "Number puzzles").click();
  await card(page, "/v/signs-wanted").scrollIntoViewIfNeeded();
  await expect.poll(() => spot(page)).toBeGreaterThan(200);
  const before = await spot(page);
  const same = async () => {
    await expect(card(page, "/v/signs-wanted")).toBeInViewport();
    await expect(card(page, "/v/fractions-explorer")).toBeAttached();
    await expect(unit(page, "Order of operations")).toHaveAttribute("aria-expanded", "false");
    expect(Math.abs((await spot(page)) - before)).toBeLessThan(5);
  };
  await card(page, "/v/signs-wanted").click();
  await page.getByRole("link", { name: "← Learn" }).click();
  await same();
  await card(page, "/v/signs-wanted").click();
  await expect(page.locator(".viewer h1")).toBeVisible();
  await page.goBack();
  await same();
  // Practice has the same ones open.
  await open(page, "/practice?subject=arithmetic");
  await expect(unit(page, "Number puzzles")).toHaveAttribute("aria-expanded", "true");
  await expect(unit(page, "Order of operations")).toHaveAttribute("aria-expanded", "false");
});

test("the Back button goes through the units and subjects chosen, and a wrong address is only ignored", async ({
  page,
}) => {
  await open(page);
  await subject(page, "Algebra").getByRole("link", { name: "Inequalities" }).click();
  await expect(page).toHaveURL(/#\/\?subject=algebra&unit=inequalities$/);
  await filters(page).click();
  await choice(page, "Logic").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Logic");
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Algebra");
  await expect(unit(page, "Inequalities")).toHaveAttribute("aria-expanded", "true");
  await page.goBack();
  await expect(page.locator(".subject-card")).toHaveCount(SUBJECTS.length);
  await open(page, "/?subject=alchemy&unit=gold");
  await expect(page.locator(".subject-card")).toHaveCount(SUBJECTS.length);
  await open(page, "/practice?subject=calculus&unit=derivatives");
  await expect(page.getByText("There are no practice sets in Calculus yet.")).toBeVisible();
  await page.getByRole("link", { name: "See Calculus on Learn" }).click();
  await expect(card(page, "/v/function-explorer")).toBeAttached();
});

test("Filters is one button that says what's chosen, and never moves the page", async ({ page }) => {
  await open(page, "/?subject=algebra");
  await expect(filters(page)).toHaveText("Filters: Algebra");
  const height = () => page.evaluate(() => document.documentElement.scrollHeight);
  const before = [await height(), await unit(page, "Equations").boundingBox()];
  await filters(page).click();
  await expect(choice(page, "Arithmetic")).toHaveText(/6$/);
  expect([await height(), await unit(page, "Equations").boundingBox()]).toEqual(before);

  await page.keyboard.press("Escape");
  await expect(choice(page, "Arithmetic")).toBeHidden();
  await expect(filters(page)).toBeFocused();
  await filters(page).click();
  await page.locator("h1").click();
  await expect(choice(page, "Arithmetic")).toBeHidden();
  await filters(page).click();
  await choice(page, "Calculus").click();
  await expect(page).toHaveURL(/subject=calculus$/);
  await expect(filters(page)).toHaveText("Filters: Calculus");
  await expect(filters(page)).toBeFocused();
  await expect(filters(page)).toHaveAttribute("aria-expanded", "false");
});

test("a search from any page finds everything, and a filter narrows it", async ({ page }) => {
  const seen = watch(page);
  for (const path of ["/", "/?subject=calculus"]) {
    await open(page, path);
    await page.getByRole("searchbox").fill("number line");
    await expect(card(page, "/v/sign-flip")).toBeVisible();
    await expect(card(page, "/v/tile-rectangles")).toHaveCount(0);
    await expect(page.locator(".first-thing")).toHaveCount(0);
    await expect(filters(page)).toHaveText("Filters");
  }
  await page.getByRole("searchbox").fill("solving");
  await filters(page).click();
  await choice(page, "Algebra").click();
  await expect(filters(page)).toHaveText("Filters: Algebra");
  await expect(card(page, "/v/solving-equations")).toBeVisible();
  // It's still there on coming back from what it found, and gone on arriving afresh.
  await card(page, "/v/solving-equations").click();
  await page.getByRole("link", { name: "← Learn" }).click();
  await expect(page.getByRole("searchbox")).toHaveValue("solving");
  await expect(filters(page)).toHaveText("Filters: Algebra");
  await page.getByRole("searchbox").fill("nothing like this");
  await expect(page.getByRole("status")).toHaveText(/No activities found in Algebra/);
  await page.getByRole("button", { name: "Show all" }).click();
  await expect(page.locator(".first-thing")).toBeVisible();
  await page.getByRole("searchbox").fill("line");
  await page.getByRole("link", { name: "Home", exact: true }).click();
  await expect(page.getByRole("searchbox")).toHaveValue("");
  expect(seen.errors).toEqual([]);
});

test("everything works by keyboard, and nothing reached with Tab is covered", async ({ page }) => {
  await open(page, "/?subject=algebra");
  await unit(page, "Inequalities").focus();
  await page.keyboard.press("Enter");
  await expect(card(page, "/v/sign-flip")).toBeVisible();
  // The button is all there is in the heading, and it names what it opens.
  const button = unit(page, "Inequalities");
  expect(await button.evaluate((b) => b.parentElement!.children.length)).toBe(1);
  expect(await button.evaluate((b) => !!document.getElementById(b.getAttribute("aria-controls")!))).toBe(true);

  await page.getByRole("link", { name: "← All subjects" }).focus();
  const reached: string[] = [];
  const last = page.getByRole("link", { name: "Privacy" });
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("Tab");
    const at = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      const { top, bottom } = el.getBoundingClientRect();
      const ring = getComputedStyle(el);
      return {
        words: el.innerText ?? "",
        href: el.getAttribute("href") ?? "",
        top,
        bottom,
        ring: ring.outlineStyle,
        fixed: !!el.closest(".site-nav, svg"),
      };
    });
    if (await last.evaluate((e) => e === document.activeElement)) break;
    reached.push(at.href);
    const { top, bottom } = await clear(page);
    if (!at.fixed) {
      expect(at.top, at.words).toBeGreaterThanOrEqual(top - 1);
      expect(at.bottom, at.words).toBeLessThanOrEqual(bottom + 1);
      expect(at.ring, at.words).toBe("solid");
    }
  }
  await expect(last).toBeFocused();
  // Inequalities is open, so its cards are reached. The other units' small links are, but not their cards.
  for (const id of ["sign-flip", "flip-quest", "solving-inequalities", "tile-rectangles"])
    expect(reached.filter((h) => h === `#/v/${id}`)).toHaveLength(1);
});

test.describe("on a small phone", () => {
  test.use({ viewport: { width: 360, height: 640 }, hasTouch: true });
  test("nothing scrolls sideways, and everything to press is big enough", async ({ page }) => {
    for (const path of ["/", "/practice", ...SUBJECTS.map((s) => `/?subject=${s.toLowerCase().replace(" ", "-")}`)]) {
      await open(page, path);
      await expect(page.locator("h1")).toBeVisible();
      if (path.includes("subject")) {
        await page.locator(".first-answers button").first().click();
        await filters(page).click();
      }
      const small = await page
        .locator("main :is(button, a, input):visible:not(.hill-secret), .subject-line a")
        .evaluateAll((all) =>
          all.filter((e) => e.getBoundingClientRect().height < 43.5).map((e) => e.textContent || e.className),
        );
      expect(small, path).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBe(360);
    }
    await open(page, "/?subject=algebra");
    await expect(page.locator(".unit-link").first()).toHaveText("How Do You See It?");
    await expect(page.locator(".unit-picture").first()).toBeHidden();
  });
});
