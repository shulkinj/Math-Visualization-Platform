import { expect, test, type Locator, type Page } from "@playwright/test";
import { PRACTICE_SITE } from "../playwright.config";
import { S } from "../src/visualizations/no-numbers-allowed/strings";
import { watch } from "./watch";

type XY = [number, number];
const open = async (page: Page) => {
  await page.goto(`${PRACTICE_SITE}/#/v/no-numbers-allowed`);
  await expect(page.getByText(S.ask)).toBeVisible({ timeout: 20_000 });
};
const press = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true }).click();
const spot = (page: Page, name: string | RegExp) =>
  page.locator(".ruler-board").getByRole("button", { name, exact: typeof name === "string" });
const middleOf = async (thing: Locator): Promise<XY> => {
  const box = (await thing.boundingBox())!;
  return [box.x + box.width / 2, box.y + box.height / 2];
};
const steps = (page: Page) => page.getByRole("list", { name: "Steps so far" }).getByRole("listitem");
const snap = async (page: Page, name: string) =>
  process.env.SHOTS
    ? page.waitForTimeout(900).then(() => page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }))
    : null;

/** The board's buttons are for keyboards and screen readers. A pointer presses the board itself. */
const clickAt = async (page: Page, thing: Locator, by: XY = [0, 0]) => {
  const [x, y] = await middleOf(thing);
  await page.mouse.click(x + by[0], y + by[1]);
};
const tapAt = async (page: Page, thing: Locator, by: XY = [0, 0]) => {
  await thing.scrollIntoViewIfNeeded();
  const [x, y] = await middleOf(thing);
  await page.touchscreen.tap(x + by[0], y + by[1]);
};
const drag = async (page: Page, thing: Locator, by: XY) => {
  const [x, y] = await middleOf(thing);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + by[0], y + by[1], { steps: 6 });
  await page.mouse.up();
};
/** Swings the pencil from one place part of the way around another. Turns are counterclockwise, and can be negative. */
const swing = async (page: Page, around: Locator, from: Locator, turns: number, during?: () => Promise<unknown>) => {
  const [[cx, cy], [x, y]] = [await middleOf(around), await middleOf(from)];
  const [r, begin] = [Math.hypot(x - cx, y - cy), Math.atan2(cy - y, x - cx)];
  await page.mouse.move(x, y);
  await page.mouse.down();
  const n = Math.ceil(Math.abs(turns) * 40);
  for (let i = 1; i <= n; i++) {
    const at = begin + (turns * 2 * Math.PI * i) / n;
    await page.mouse.move(cx + r * Math.cos(at), cy - r * Math.sin(at));
  }
  await during?.();
  await page.mouse.up();
};
const dragTo = async (page: Page, from: Locator, to: Locator | XY) => {
  const end = Array.isArray(to) ? to : await middleOf(to);
  await page.mouse.move(...(await middleOf(from)));
  await page.mouse.down();
  await page.mouse.move(...end, { steps: 6 });
  await page.mouse.up();
};
const WHOLE = "Draw the whole circle";
const crossings = (page: Page) => page.locator(".ruler-crossing");
/** How long the page draws each side. */
const sides = (page: Page) =>
  page.locator(".nna-sides i").evaluateAll((all) => all.map((el) => el.getBoundingClientRect().width));
const expectEqual = async (page: Page, equal: boolean) => {
  const long = await sides(page);
  expect(long).toHaveLength(3);
  const apart = Math.max(...long) - Math.min(...long);
  if (equal) expect(apart).toBeLessThan(0.5);
  else expect(apart).toBeGreaterThan(5);
};

test("the triangle by mouse: by eye it falls apart, and with two circles it doesn't", async ({ page }) => {
  const seen = watch(page);
  await open(page);
  await snap(page, "d1");
  // Find where the corner should be, take it back, and put a point there by eye.
  const circles = async () => {
    await press(page, "Compass");
    const [a, b] = [spot(page, "Point A"), spot(page, "Point B")];
    await clickAt(page, a);
    await clickAt(page, b);
    await swing(page, a, b, 1);
    await clickAt(page, b);
    await clickAt(page, a);
    await swing(page, b, a, 0.98);
    await expect(steps(page)).toHaveText(["Circle around A, as wide as A to B", "Circle around B, as wide as B to A"]);
  };
  await circles();
  await snap(page, "d2");
  const corner = await middleOf(spot(page, /^Upper: |^Left: /));
  await press(page, "Start over");
  await press(page, "Point");
  await page.mouse.click(...corner);
  await expect(steps(page)).toHaveText(["Point C, placed by eye"]);
  await press(page, S.done);
  await clickAt(page, spot(page, "Point C, placed by eye"));
  await expect(page.getByText(S.wrong["by-eye"])).toBeVisible();
  await drag(page, spot(page, "Point B"), [-70, 50]);
  await expectEqual(page, false);
  await snap(page, "d3");

  await press(page, "Start over");
  await circles();
  await press(page, S.done);
  await clickAt(page, spot(page, /^Upper: |^Left: /));
  await expect(page.getByText(S.right)).toBeVisible();
  await snap(page, "d4");
  for (const by of [
    [-70, 50],
    [40, 30],
  ] as XY[]) {
    await drag(page, spot(page, "Point B"), by);
    await expect(page.getByText(S.right)).toBeVisible();
    await expectEqual(page, true);
  }
  await snap(page, "d5");
  await press(page, "Undo");
  await expect(page.getByText(S.right)).toBeVisible();
  await press(page, S.again);
  await expect(steps(page)).toHaveCount(0);
  expect(seen.errors).toEqual([]);
});

test("two small arcs are enough, and their crossing shows as the pencil gets there", async ({ page }) => {
  await open(page);
  const [a, b] = [spot(page, "Point A"), spot(page, "Point B")];
  await clickAt(page, a);
  await clickAt(page, b);
  await swing(page, a, b, 0.22, () => snap(page, "s1"));
  await expect(steps(page)).toHaveText(["Arc around A, as wide as A to B"]);
  await expect(crossings(page)).toHaveCount(0);
  await clickAt(page, b);
  await clickAt(page, a);
  // The other way around, stopping short, and then far enough, all in one stroke.
  await swing(page, b, a, -0.1, async () => expect(crossings(page)).toHaveCount(0));
  await expect(crossings(page)).toHaveCount(0);
  await swing(page, b, a, -0.22, async () => {
    await expect(crossings(page)).toHaveCount(1);
    await snap(page, "s2");
  });
  // The second stroke joined the first.
  await expect(steps(page)).toHaveCount(2);
  await expect(crossings(page)).toHaveCount(1);
  await press(page, S.done);
  await clickAt(page, spot(page, /cross$/));
  await expect(page.getByText(S.right)).toBeVisible();
  await drag(page, b, [-60, 40]);
  await expectEqual(page, true);
  await snap(page, "s3");
});

test("the compass opens with a drag, and carries its width to another center", async ({ page }) => {
  await open(page);
  const [a, b] = [spot(page, "Point A"), spot(page, "Point B")];
  await dragTo(page, a, b);
  await press(page, WHOLE);
  await dragTo(page, a, b);
  await press(page, WHOLE);
  await expect(steps(page)).toHaveText(["Circle around A, as wide as A to B", "Circle around B, as wide as A to B"]);
  // The same without dragging.
  await press(page, "Undo");
  await clickAt(page, a);
  await clickAt(page, b);
  await clickAt(page, b);
  await press(page, "Keep the width, A to B");
  await press(page, WHOLE);
  await expect(steps(page).last()).toHaveText("Circle around B, as wide as A to B");
  // Undoing a point the compass stands on puts the compass away.
  await clickAt(page, spot(page, /cross$/).first());
  await expect(page.getByText("Now open the compass from C. Choose how far.")).toBeVisible();
  await press(page, "Undo");
  await expect(page.getByText("Choose a center for the compass.")).toBeVisible();
});

test("a line is dragged from point to point, and needs a point to go to", async ({ page }) => {
  await open(page);
  await press(page, "Line");
  const [a, b] = [spot(page, "Point A"), spot(page, "Point B")];
  const [x, y] = await middleOf(a);
  await dragTo(page, a, [x + 90, y + 20]);
  await expect(steps(page)).toHaveCount(0);
  await page.mouse.move(x, y);
  await page.mouse.down();
  const [bx, by] = await middleOf(b);
  await page.mouse.move((x + bx) / 2 + 30, (y + by) / 2, { steps: 3 });
  await snap(page, "l1");
  await page.mouse.move(bx + 5, by - 6, { steps: 3 });
  await page.mouse.up();
  await expect(steps(page)).toHaveText(["Line through A and B"]);
});

test("a changed width is named", async ({ page }) => {
  await open(page);
  await press(page, "Point");
  await clickAt(page, spot(page, "Point B"), [30, -40]);
  await press(page, "Compass");
  for (const p of ["Point A", "Point B"]) await clickAt(page, spot(page, p));
  await press(page, WHOLE);
  for (const p of ["Point B", "Point C, placed by eye"]) await clickAt(page, spot(page, p));
  await press(page, WHOLE);
  await press(page, S.done);
  await clickAt(page, spot(page, /around A and .* around B cross/).first());
  await expect(page.getByText(S.wrong["changed-width"])).toBeVisible();
});

test("the triangle with the keyboard alone", async ({ page }) => {
  await open(page);
  const reach = async (target: Locator) => {
    for (let i = 0; i < 60; i++) {
      if (await target.evaluate((el) => el === document.activeElement)) return;
      await page.keyboard.press("Tab");
    }
    throw new Error("The keyboard can't get there");
  };
  /** Into the board with Tab, then from point to point with the arrow keys. */
  const goTo = async (target: Locator) => {
    const on = page.locator('.ruler-spot[tabindex="0"]');
    await reach(on);
    for (let i = 0; i < 20; i++) {
      const [to, from] = [await middleOf(target), await middleOf(page.locator(".ruler-spot:focus"))];
      const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
      if (Math.abs(dx) + Math.abs(dy) < 1) return;
      const [across, down] = [dx > 0 ? "ArrowRight" : "ArrowLeft", dy > 0 ? "ArrowDown" : "ArrowUp"];
      await page.keyboard.press(Math.abs(dx) > Math.abs(dy) === i % 4 < 3 ? across : down);
    }
    throw new Error("The arrow keys can't get there");
  };
  for (const [center, end] of [
    ["Point A", "Point B"],
    ["Point B", "Point A"],
  ]) {
    await goTo(spot(page, center));
    await page.keyboard.press("Enter");
    await goTo(spot(page, end));
    await page.keyboard.press("Enter");
    await reach(page.getByRole("button", { name: WHOLE }));
    await page.keyboard.press("Enter");
    // Back to the board, as Tab only goes forward here.
    await page.locator('.ruler-spot[tabindex="0"]').focus();
  }
  await expect(steps(page)).toHaveCount(2);
  await reach(page.getByRole("button", { name: S.done }));
  await page.keyboard.press("Enter");
  // Back to the top of the page, as Tab only goes forward here.
  await page.getByRole("button", { name: S.back }).focus();
  await page.keyboard.press("Shift+Tab");
  await goTo(spot(page, /cross$/).last());
  await page.keyboard.press("Space");
  await expect(page.getByText(S.right)).toBeVisible();
  await page.keyboard.press("Shift+Tab");
  await goTo(spot(page, "Point B"));
  await page.keyboard.press("Enter");
  for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowDown");
  await expect(page.getByText(S.right)).toBeVisible();
  await expectEqual(page, true);
});

test("a point can be placed and moved without a pointer", async ({ page }) => {
  await open(page);
  await press(page, "Point");
  await page.getByRole("button", { name: "Put a point in an empty place" }).focus();
  await page.keyboard.press("Enter");
  const c = spot(page, "Point C, placed by eye");
  const before = await middleOf(c);
  await c.focus();
  await page.keyboard.press("ArrowRight");
  expect((await middleOf(c))[0] - before[0]).toBeCloseTo(10, 0);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true });

  test("the triangle by touch, with nothing too small or too wide", async ({ page }) => {
    const seen = watch(page);
    await open(page);
    await snap(page, "m1");
    // Taps a few pixels off, as fingers are, then a swing with a finger well outside the circle.
    const cdp = await page.context().newCDPSession(page);
    const finger = (type: "touchStart" | "touchMove" | "touchEnd", at?: XY) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] });
    for (const [p, q, by] of [
      ["Point A", "Point B", [6, 8]],
      ["Point B", "Point A", [-7, 5]],
    ] as [string, string, XY][]) {
      await tapAt(page, spot(page, p), by);
      await tapAt(page, spot(page, q), [-by[1], by[0]]);
      const scrolled = await page.locator(".ruler-board").boundingBox();
      const [[cx, cy], [x, y]] = [await middleOf(spot(page, p)), await middleOf(spot(page, q))];
      const spin = (t: number): XY => {
        const at = Math.atan2(cy - y, x - cx) + t * 2 * Math.PI;
        const r = Math.hypot(x - cx, y - cy) + 12;
        return [cx + r * Math.cos(at), cy - r * Math.sin(at)];
      };
      await finger("touchStart", spin(0));
      for (let i = 1; i <= 36; i++) await finger("touchMove", spin(i / 36));
      if (p === "Point B") await snap(page, "m5");
      await finger("touchEnd");
      // The page stayed put.
      expect(await page.locator(".ruler-board").boundingBox()).toEqual(scrolled);
    }
    await expect(steps(page)).toHaveCount(2);
    await snap(page, "m2");
    const small = await page.locator(".nna-root button:not(.ruler-place)").evaluateAll((all) =>
      all
        .map((el) => ({ name: el.textContent || el.ariaLabel, box: el.getBoundingClientRect() }))
        .filter(({ box }) => box.width < 43.9 || box.height < 43.9)
        .map(({ name }) => name),
    );
    expect(small).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    await page.getByRole("button", { name: S.done }).tap();
    await tapAt(page, spot(page, /cross$/).first(), [5, -6]);
    await expect(page.getByText(S.right)).toBeVisible();
    await snap(page, "m3");
    expect(seen.errors).toEqual([]);
  });

  test("two places close together are asked about", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "Point", exact: true }).tap();
    await tapAt(page, spot(page, "Point B"), [34, 0]);
    await page.getByRole("button", { name: "Move", exact: true }).tap();
    const [c, b] = [await middleOf(spot(page, /by eye/)), await middleOf(spot(page, "Point B"))];
    await tapAt(page, spot(page, /by eye/));
    // Tap a clear place first, since a tap beside B would mean B.
    await page.touchscreen.tap(b[0] + 40, b[1]);
    expect(c[0]).toBeGreaterThan(b[0]);
    await spot(page, /by eye/).focus();
    await page.keyboard.press("Enter");
    for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: "Line", exact: true }).tap();
    await tapAt(page, spot(page, "Point B"), [5, 0]);
    const ask = page.getByRole("group", { name: "Which one?" });
    await expect(ask).toBeVisible();
    await snap(page, "m4");
    await ask.getByRole("button", { name: /Point C/ }).tap();
    await expect(ask).toBeHidden();
    await tapAt(page, spot(page, "Point A"));
    await expect(steps(page).last()).toHaveText("Line through C and A");
  });
});
