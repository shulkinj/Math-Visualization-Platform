import { expect, test, type Locator, type Page } from "@playwright/test";
import { LOCAL_SITE } from "../playwright.config";

/** The moving pictures on cards. The background is paused, so that anything else that moves is noticed. */

/** Counts requests for animation frames, and changes to each picture. Ask with `moved` and `frames`. */
async function count(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { frames: number; changes: Map<Element, number> };
    w.frames = 0;
    w.changes = new Map();
    const ask = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (f) => (w.frames++, ask(f));
    const watch = () =>
      new MutationObserver((all) => {
        for (const { target } of all) {
          const at = target instanceof Element ? target : target.parentElement;
          const svg = at?.closest(".activity-picture > svg, .unit-picture > svg");
          if (svg) w.changes.set(svg, (w.changes.get(svg) ?? 0) + 1);
        }
      }).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
    if (document.body) watch();
    else document.addEventListener("DOMContentLoaded", watch);
  });
}
const frames = (page: Page) => page.evaluate(() => (window as unknown as { frames: number }).frames);
/** Which activities' or subjects' pictures have changed since the last time this was asked. */
const moved = (page: Page) =>
  page.evaluate(() => {
    const { changes } = window as unknown as { changes: Map<Element, number> };
    const all = [...changes.keys()].map((svg) => svg.closest("a")!.getAttribute("href")!);
    changes.clear();
    return [...new Set(all)].sort();
  });

async function start(page: Page, path: string) {
  await count(page);
  await page.goto(`${LOCAL_SITE}/?scene=klein#${path}`);
  await page.getByRole("button", { name: "Pause the background animation" }).click();
  await page.mouse.move(2, 300);
}
/** Until everything that plays by itself has. */
const settle = async (page: Page) => {
  await page.waitForTimeout(7000);
  await moved(page);
};
const still = async (page: Page) => {
  const before = await frames(page);
  await page.waitForTimeout(700);
  expect(await moved(page)).toEqual([]);
  expect(await frames(page)).toBe(before);
};
/** Notes each time a picture starts from its beginning, by how much of it has been drawn. */
const plays = async (page: Page, picture: Locator, act: () => Promise<void>, href: string) => {
  const rest = await picture.innerHTML();
  await act();
  await expect.poll(() => picture.innerHTML()).not.toBe(rest);
  await page.waitForTimeout(5600);
  expect(await picture.innerHTML()).toBe(rest);
  expect(await moved(page)).toEqual([href]);
};

test("seven seconds after opening, nothing moves and nothing asks for frames", async ({ page }) => {
  await start(page, "/");
  await settle(page);
  await still(page);
  await page.goto(`${LOCAL_SITE}/?scene=klein#/?subject=algebra&unit=inequalities`);
  await settle(page);
  await still(page);
});

for (const [kind, path, css, href] of [
  ["a subject", "/", ".subject-open", "#/?subject=arithmetic"],
  ["a card", "/?subject=algebra&unit=inequalities", "a.activity", "#/v/flip-quest"],
  ["a small link", "/?subject=algebra", "a.unit-link", "#/v/flip-quest"],
])
  test(`${kind} plays each time it's hovered or reached with Tab, and nothing else does`, async ({ page }) => {
    test.setTimeout(90_000);
    await start(page, path);
    await settle(page);
    const link = page.locator(`${css}[href="${href}"]`);
    const picture = link.locator("svg").first();
    for (let i = 0; i < 3; i++) {
      await plays(page, picture, () => link.hover(), href);
      await page.mouse.move(2, 300);
    }
    // Tab, from whatever comes before it.
    await link.evaluate((a) => {
      const all = [...document.querySelectorAll<HTMLElement>("main :is(a, button, input), .subject-line a")].filter(
        (e) => e.offsetParent !== null || e.closest("svg"),
      );
      all[all.indexOf(a as HTMLElement) - 1].focus();
    });
    await page.waitForTimeout(5600);
    await moved(page);
    await plays(page, picture, () => page.keyboard.press("Tab"), href);
    await expect(link).toBeFocused();
    await still(page);
  });

test("a hover while it's playing doesn't start it over", async ({ page }) => {
  await start(page, "/?subject=calculus");
  await page.locator("a.activity").scrollIntoViewIfNeeded();
  await settle(page);
  const card = page.locator("a.activity");
  const picture = card.locator("svg");
  const rest = await picture.innerHTML();
  const from = Date.now();
  await card.hover();
  await page.waitForTimeout(1500);
  await page.mouse.move(2, 300);
  await card.hover();
  await expect.poll(() => picture.innerHTML(), { intervals: [50] }).not.toBe(rest);
  await expect.poll(() => picture.innerHTML(), { intervals: [50], timeout: 9000 }).toBe(rest);
  // It's 5 seconds long at most, so starting over would take longer than this.
  expect(Date.now() - from).toBeLessThan(6000);
  await page.waitForTimeout(700); // its last few frames look the same
  await moved(page);
  await still(page);
});

test.describe("by touch", () => {
  test.use({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true });

  test("a card plays every time it comes back into view, and small pictures never do", async ({ page }) => {
    test.setTimeout(90_000);
    await start(page, "/");
    await settle(page);
    const last = "#/?subject=logic";
    for (let i = 0; i < 3; i++) {
      await page.locator(`.subject-open[href="${last}"]`).scrollIntoViewIfNeeded();
      await expect.poll(() => moved(page)).toContain(last);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(300);
      await moved(page);
      await expect.poll(() => moved(page)).not.toContain(last);
    }
    await page.goto(`${LOCAL_SITE}/?scene=klein#/?subject=algebra`);
    await moved(page);
    await page.waitForTimeout(1500);
    for (const y of [300, 900, 0]) {
      await page.evaluate((to) => window.scrollTo(0, to), y);
      await page.waitForTimeout(400);
    }
    expect(await moved(page)).toEqual([]);
  });

  for (const [path, picture] of [
    ["/", ".subject-open"],
    ["/?subject=algebra", "a.activity"],
  ])
    test(`while scrolling ${path}, no picture off the screen moves`, async ({ page }) => {
      await start(page, path);
      const all = page.getByRole("button", { name: "Open all" });
      if (await all.count()) await all.click();
      await expect(page.locator(picture).first()).toBeVisible();
      const wrong = await page.evaluate(async (css) => {
        const pictures = [...document.querySelectorAll(`${css} svg`)];
        const before = new Map(pictures.map((p) => [p, p.innerHTML]));
        const away = new Map<Element, number>();
        const wrong = new Set<string>();
        let steps = 0;
        const bottom = document.documentElement.scrollHeight - innerHeight;
        for (let i = 0; i <= 160; i++) {
          window.scrollTo(0, bottom * (1 - Math.abs(1 - i / 80)));
          await new Promise((done) => setTimeout(done, 25));
          for (const p of pictures) {
            const { top, bottom: end } = p.getBoundingClientRect();
            const off = end < 0 || top > innerHeight;
            const now = p.innerHTML;
            // It gets a moment to notice that it has left.
            away.set(p, off ? (away.get(p) ?? 0) + 1 : 0);
            if (now !== before.get(p)) {
              steps++;
              if (away.get(p)! > 4) wrong.add(p.closest("a")!.getAttribute("href")!);
            }
            before.set(p, now);
          }
        }
        return { wrong: [...wrong], steps };
      }, picture);
      expect(wrong.steps).toBeGreaterThan(20);
      expect(wrong.wrong).toEqual([]);
    });
});

test.describe("with reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("nothing moves on hover, Tab or scrolling", async ({ page }) => {
    await count(page);
    for (const path of ["/", "/?subject=algebra&unit=inequalities"]) {
      await page.goto(`${LOCAL_SITE}/?scene=klein#${path}`);
      await expect(page.locator("main svg").first()).toBeAttached();
      await page.waitForTimeout(1800);
      await moved(page);
      const before = await frames(page);
      for (const link of (await page.locator("a:is(.subject-open, .activity, .unit-link)").all()).slice(0, 4)) {
        await link.hover();
        await link.focus();
        await page.keyboard.press("Tab");
      }
      await page.mouse.wheel(0, 600);
      await page.waitForTimeout(800);
      expect(await moved(page)).toEqual([]);
      expect(await frames(page)).toBe(before);
    }
  });
});
