import { expect, test, type Locator, type Page } from "@playwright/test";
import lz from "lz-string";
import { PRACTICE_SITE } from "../playwright.config";
import { draw, givenCount, type Slip } from "../src/core/constructions";
import type { WalkStep } from "../src/core/puzzles";
import { FLAWS, NOT_THIS } from "../src/visualizations/no-numbers-allowed/flaws";
import practice, {
  flawIn,
  startFor,
  writeProblem,
  type Built,
  type BuildProblem,
  type ReviewProblem,
  type RulerProblem,
} from "../src/visualizations/no-numbers-allowed/practice";
import examples from "../src/visualizations/no-numbers-allowed/practice.examples";
import { P } from "../src/visualizations/no-numbers-allowed/practiceStrings";
import { explain } from "../src/visualizations/no-numbers-allowed/say";
import { REACH } from "../src/visualizations/no-numbers-allowed/tasks";
import {
  EYE_WALK,
  HALF_WALK,
  PARTS,
  S,
  WHY_WALK,
  WIDTH_WALK,
  type Part,
} from "../src/visualizations/no-numbers-allowed/strings";
import { watch } from "./watch";

type XY = [number, number];
/** Opens a part of the Learn page. The first tests are about the board, in the part with the triangle. */
const open = async (page: Page, part: Exclude<Part, "names"> = "circles") => {
  await page.goto(`${PRACTICE_SITE}/#/v/no-numbers-allowed`);
  await expect(page.getByText(S.eye.ask)).toBeVisible({ timeout: 20_000 });
  for (let i = 0; i < PARTS.indexOf(part); i++) await page.getByRole("button", { name: S.skip, exact: true }).click();
  await expect(page.getByRole("heading", { name: S[part].ask })).toBeVisible();
};
/** The next part is offered plainly once this one is done. */
const finished = (page: Page) => expect(page.getByRole("button", { name: S.next, exact: true })).toBeVisible();
/** Answers every question, trying a wrong answer first. */
const answer = async (page: Page, walk: readonly WalkStep[], each?: (i: number) => Promise<unknown>) => {
  for (const [i, { prompt, options, why }] of walk.entries()) {
    await expect(page.getByText(prompt)).toBeVisible();
    for (const o of [options.find((o) => !o.correct)!, options.find((o) => o.correct)!]) {
      await page.locator(".pz-options").getByRole("button", { name: o.label }).click();
      await expect(page.getByText(o.feedback)).toBeVisible();
    }
    await expect(page.getByText(why)).toBeVisible();
    await each?.(i);
    await page.getByRole("button", { name: i + 1 < walk.length ? "Next question" : "Finish" }).click();
  }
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
  await press(page, S.circles.done);
  await clickAt(page, spot(page, "Point C, placed by eye"));
  await expect(page.getByText(S.circles.wrong["by-eye"])).toBeVisible();
  await drag(page, spot(page, "Point B"), [-70, 50]);
  await expectEqual(page, false);
  await snap(page, "d3");

  await press(page, "Start over");
  await circles();
  await press(page, S.circles.done);
  await clickAt(page, spot(page, /^Upper: |^Left: /));
  await expect(page.getByText(S.circles.right)).toBeVisible();
  await snap(page, "d4");
  for (const by of [
    [-70, 50],
    [40, 30],
  ] as XY[]) {
    await drag(page, spot(page, "Point B"), by);
    await expect(page.getByText(S.circles.right)).toBeVisible();
    await expectEqual(page, true);
  }
  await snap(page, "d5");
  await press(page, "Undo");
  await expect(page.getByText(S.circles.right)).toBeVisible();
  await press(page, S.circles.again);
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
  await press(page, S.circles.done);
  await clickAt(page, spot(page, /cross$/));
  await expect(page.getByText(S.circles.right)).toBeVisible();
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
  await press(page, S.circles.done);
  await clickAt(page, spot(page, /around A and .* around B cross/).first());
  await expect(page.getByText(S.circles.wrong["changed-width"])).toBeVisible();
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
  await reach(page.getByRole("button", { name: S.circles.done }));
  await page.keyboard.press("Enter");
  // Back to the top of the page, as Tab only goes forward here.
  await page.getByRole("button", { name: S.keep }).focus();
  await page.keyboard.press("Shift+Tab");
  await goTo(spot(page, /cross$/).last());
  await page.keyboard.press("Space");
  await expect(page.getByText(S.circles.right)).toBeVisible();
  await page.keyboard.press("Shift+Tab");
  await goTo(spot(page, "Point B"));
  await page.keyboard.press("Enter");
  for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowDown");
  await expect(page.getByText(S.circles.right)).toBeVisible();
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

test("Learn: a corner placed by eye stops matching when the page moves B", async ({ page }) => {
  const seen = watch(page);
  await open(page, "eye");
  // Somewhere that's plainly wrong first.
  const [a, b] = [await middleOf(spot(page, "Point A")), await middleOf(spot(page, "Point B"))];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const third: XY = [a[0] + dx / 2 + dy * 0.866, a[1] + dy / 2 - dx * 0.866];
  await page.mouse.click(third[0] + 50, third[1] + 30);
  await expect(page.getByText(/still sticks out/)).toBeVisible();
  await expect(page.getByRole("button", { name: S.eye.done })).toBeDisabled();
  await dragTo(page, spot(page, /by eye/), [third[0] + 2, third[1] + 1]);
  await snap(page, "L1a");
  await press(page, S.eye.done);
  await expect(page.getByText(S.eye.broke)).toBeVisible();
  await expectEqual(page, false);
  await snap(page, "L1b");
  await answer(page, EYE_WALK);
  await finished(page);
  await press(page, S.eye.again);
  await expect(page.getByText(S.eye.place)).toBeVisible();
  expect(seen.errors).toEqual([]);
});

test("Learn: hints come one at a time, and the lesson after the triangle", async ({ page }) => {
  await open(page, "circles");
  for (const [i, hint] of S.circles.hints.entries()) {
    await expect(page.getByText(hint)).toHaveCount(0);
    await press(page, i ? S.moreHint : S.hint);
    await expect(page.getByText(hint)).toBeVisible();
  }
  for (const [p, q] of ["AB", "BA"]) {
    await clickAt(page, spot(page, `Point ${p}`));
    await clickAt(page, spot(page, `Point ${q}`));
    await press(page, WHOLE);
  }
  await press(page, S.circles.done);
  await clickAt(page, spot(page, /cross$/).first());
  await expect(page.getByText(S.circles.lesson)).toBeVisible();
  await snap(page, "L2");
  await finished(page);
});

test("Learn: why it works, and how narrow is too narrow", async ({ page }) => {
  await open(page, "why");
  await answer(page, WHY_WALK, async (i) => {
    await expect(page.locator(".ruler-same")).toHaveCount([2, 2, 3, 0][i]);
    await snap(page, `L3${"abcd"[i]}`);
  });
  await expect(page.getByText(S.why.lesson)).toBeVisible();
  await press(page, S.next);

  const both = page.getByRole("slider", { name: S.width.both });
  await expect(page.locator(".nna-how")).toHaveText(S.width.twice);
  await both.fill("40");
  await expect(page.locator(".nna-how")).toHaveText(S.width.touch);
  await snap(page, "L4a");
  await both.press("ArrowLeft");
  await expect(page.locator(".nna-how")).toHaveText(S.width.apart);
  await answer(page, WIDTH_WALK, async (i) => {
    if (i !== 2) return;
    await page.getByRole("slider", { name: S.width.a }).fill("90");
    await page.getByRole("slider", { name: S.width.b }).fill("8");
    await expect(page.locator(".nna-how")).toHaveText(S.width.within);
    await page.getByRole("slider", { name: S.width.b }).fill("50");
    await expect(page.locator(".nna-how")).toHaveText(S.width.twice);
    await snap(page, "L4b");
  });
  await expect(page.getByText(S.width.lesson)).toBeVisible();
  await finished(page);
});

test("Learn: the middle of a segment, and why", async ({ page }) => {
  await open(page, "half");
  await press(page, "Line");
  await dragTo(page, spot(page, /cross$/).first(), spot(page, /cross$/).last());
  await press(page, S.half.done);
  await clickAt(page, spot(page, /segment AB and line|line .* and segment AB|segment AB.*cross/).first());
  await expect(page.getByText(S.half.right)).toBeVisible();
  await press(page, S.reasonWords.why);
  await snap(page, "L5a");
  for (let i = 1; i < S.half.steps.length; i++) await press(page, S.reasonWords.more);
  await expect(page.locator(".ruler-square")).toBeVisible();
  await drag(page, spot(page, "Point B"), [-40, -50]);
  await expect(page.getByText(S.half.right)).toBeVisible();
  await snap(page, "L5b");
  await answer(page, HALF_WALK);
  await finished(page);
});

test("Learn: six steps around a circle", async ({ page }) => {
  await open(page, "walk");
  await press(page, "7");
  for (let i = 0; i < 6; i++) {
    await press(page, S.walk.step);
    if (i === 2) {
      await snap(page, "L6a");
      await drag(page, spot(page, "Point B"), [-30, -60]);
    }
  }
  await expect(page.getByText(S.walk.there)).toBeVisible();
  await expect(page.getByRole("button", { name: S.walk.step })).toHaveCount(0);
  await press(page, S.walk.all);
  await snap(page, "L6b");
  await press(page, S.walk.other);
  await expect(page.getByText(S.walk.otherSays)).toBeVisible();
  await press(page, S.reasonWords.why);
  await press(page, S.reasonWords.more);
  await press(page, S.reasonWords.more);
  await expect(page.locator(".ruler-outline")).toHaveCount(6);
  await snap(page, "L6c");
  await finished(page);
  await press(page, S.walk.again);
  await expect(page.getByText(S.walk.kept)).toBeVisible();
});

test("Learn: half an angle, then the names", async ({ page }) => {
  await open(page, "angle");
  await clickAt(page, spot(page, "Point A"));
  await clickAt(page, spot(page, "Point B"));
  await press(page, WHOLE);
  const other = spot(page, /line AC and the circle around A cross/);
  // Carry the same width to each side.
  await dragTo(page, spot(page, "Point A"), spot(page, "Point B"));
  await press(page, WHOLE);
  await dragTo(page, spot(page, "Point B"), other);
  await press(page, WHOLE);
  await expect(steps(page).last()).toHaveText("Circle around D, as wide as A to B");
  await press(page, "Line");
  await dragTo(page, spot(page, "Point A"), spot(page, /around B and the circle around D cross/).last());
  await press(page, S.angle.done);
  await clickAt(page, spot(page, "Point E"));
  await expect(page.getByText(S.angle.right)).toBeVisible();
  await drag(page, spot(page, "Point C"), [30, -30]);
  await expect(page.getByText(S.angle.right)).toBeVisible();
  for (const say of [S.reasonWords.why, S.reasonWords.more, S.reasonWords.more]) await press(page, say);
  await snap(page, "L7");
  await press(page, S.next);
  await expect(page.getByText("Perpendicular bisector", { exact: true })).toBeVisible();
  await snap(page, "L8");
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
    await page.getByRole("button", { name: S.circles.done }).tap();
    await tapAt(page, spot(page, /cross$/).first(), [5, -6]);
    await expect(page.getByText(S.circles.right)).toBeVisible();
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

  test("Learn: every part fits, with nothing too small to tap", async ({ page }) => {
    const seen = watch(page);
    await open(page, "eye");
    for (const [i, part] of PARTS.entries()) {
      if (part === "eye") {
        const [a, b] = [await middleOf(spot(page, "Point A")), await middleOf(spot(page, "Point B"))];
        const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
        await page.touchscreen.tap(a[0] + dx / 2 + dy * 0.866, a[1] + dy / 2 - dx * 0.866);
      }
      if (part === "walk") {
        await page.getByRole("button", { name: "6", exact: true }).tap();
        for (let n = 0; n < 6; n++) await page.getByRole("button", { name: S.walk.step }).tap();
      }
      await snap(page, `P${i + 1}`);
      const small = await page.locator(".nna-root :is(button, input):not(.ruler-place)").evaluateAll((all) =>
        all
          .map((el) => ({ name: el.textContent || el.ariaLabel, box: el.getBoundingClientRect() }))
          .filter(({ box }) => box.width < 43.9 || box.height < 43.9)
          .map(({ name }) => name),
      );
      expect(small, part).toEqual([]);
      const wide = await page.locator(".nna-root").evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(wide, part).toBeLessThanOrEqual(0);
      if (part !== "names") await page.getByRole("button", { name: /^(Next|Skip)$/ }).tap();
    }
    expect(seen.errors).toEqual([]);
  });
});

/* ---- practice ---- */

const verdict = (page: Page) => page.locator(".set-verdict");
const openSet = async (page: Page, mode: string, count: number, seed = 3, level = 1) => {
  await page.goto(
    `${PRACTICE_SITE}/#/dev/practice/no-numbers-allowed?level=${level}&count=${count}&seed=${seed}&mode=${mode}`,
  );
  await expect(page.locator(".set-player")).toBeVisible({ timeout: 20_000 });
  return practice.generate({ seed, level, mode, count });
};
const next = (page: Page) => page.getByRole("button", { name: /Next problem|See how you did|Finish/ }).click();

type Poke = (at: XY) => Promise<unknown>;
/** Where a place on the paper is on the page. */
const onPage = async (page: Page, [x, y]: readonly [number, number]): Promise<XY> => {
  const board = page.locator(".ruler-board");
  await board.scrollIntoViewIfNeeded();
  const box = (await board.boundingBox())!;
  const unit = Math.min(box.width, box.height) / (2 * REACH);
  return [box.x + box.width / 2 + x * unit, box.y + box.height / 2 - y * unit];
};
/** Does a right construction the way a student would, and points to where it ends. */
const construct = async (page: Page, problem: RulerProblem, poke: Poke) => {
  const { steps: right, answer } = examples.solve(problem) as Built;
  const start = startFor(problem);
  const figure = draw(start, right);
  const at = async (id: number) => {
    const thing = figure[id];
    if (thing?.kind !== "point") throw new Error("Not a point");
    await poke(await onPage(page, thing.at));
  };
  for (const step of right) {
    if (step.make === "line") {
      await press(page, "Line");
      for (const id of step.through) await at(id);
      await press(page, "Compass");
    }
    if (step.make === "halve" || step.make === "split") {
      await press(page, step.make === "halve" ? "Halve a length" : "Halve an angle");
      for (const id of step.make === "halve" ? step.between : [step.corner, ...step.sides]) await at(id);
      await press(page, "Compass");
    }
    if (step.make !== "circle") continue;
    const [a, b] = step.width;
    if (step.width.includes(step.center)) {
      await at(step.center);
      await at(step.center === a ? b : a);
    } else {
      await at(a);
      await at(b);
      await at(step.center);
      await page.getByRole("button", { name: /^Keep the width/ }).click();
    }
    await press(page, WHOLE);
  }
  await press(page, P.done);
  await expect(page.getByText(answer.length > 1 ? P.points(answer.length, []) : P.point)).toBeVisible();
  for (const id of answer) await at(id);
  expect(answer[0]).toBeGreaterThanOrEqual(givenCount(start));
};

for (const [name, viewport, hasTouch] of [
  ["by mouse on a Chromebook", { width: 1366, height: 768 }, false],
  ["by touch on a phone", { width: 390, height: 740 }, true],
] as const)
  test.describe(name, () => {
    test.use({ viewport, hasTouch });
    const poke = (page: Page) => (at: XY) => (hasTouch ? page.touchscreen.tap(...at) : page.mouse.click(...at));

    for (const [level, count] of [
      [1, 6],
      [2, 4],
      [3, 4],
      [4, 4],
    ])
      test(`every kind of problem at level ${level} can be built`, async ({ page }) => {
        const seen = watch(page);
        const problems = await openSet(page, "solve", count, 3, level);
        expect(new Set(problems.map((p) => p.task)).size).toBe(count);
        for (const [i, p] of problems.entries()) {
          if (p.kind !== "build") throw new Error("Not one to build");
          const words = P.tasks[p.task];
          await expect(page.getByRole("heading", { name: words.ask })).toBeVisible();
          // First by eye, in the right place, which isn't enough.
          await press(page, "Point");
          const { steps: right, answer } = examples.solve(p) as Built;
          const ends = answer.map((id) => draw(startFor(p), right)[id]);
          const tapAll = async () => {
            for (const end of ends) {
              if (end?.kind !== "point") throw new Error("Not a point");
              await poke(page)(await onPage(page, end.at));
            }
          };
          await tapAll();
          await press(page, P.done);
          await tapAll();
          await expect(verdict(page)).toContainText(practice.mistakes["by-eye"].student!);
          await press(page, "Start over");
          await press(page, "Compass");
          await construct(page, p, poke(page));
          await expect(verdict(page)).toHaveText("Correct!");
          await expect(page.getByText(words.why)).toBeVisible();
          await snap(page, `P${hasTouch ? "phone" : "lap"}-${p.task}`);
          expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThan(1);
          if (i < count - 1) await next(page);
        }
        expect(seen.errors).toEqual([]);
      });

    for (const level of [1, 2, 3, 4])
      test(`the mistake can be found and explained at level ${level}`, async ({ page }) => {
        const seen = watch(page);
        const problems = (await openSet(page, "spot", 4, 3, level)) as ReviewProblem[];
        // Every kind of mistake comes up once.
        expect(new Set(problems.map((p) => flawIn(p).slip)).size).toBe(4);
        for (const [i, p] of problems.entries()) {
          const { step, slip } = flawIn(p);
          await page.getByRole("button", { name: "Skip to the end" }).click();
          const row = (n: number) => page.locator(".eqv-spot-steps li button").nth(n);
          const reason = (r: Slip) => page.locator(".eqv-ask").getByRole("button", { name: FLAWS[r].name });
          const [fine, other] = [step === 0 ? 1 : 0, p.reasons.find((r) => r !== slip)!];
          await row(fine).click();
          await reason(slip).click();
          await expect(row(fine)).toContainText("This step is fine");
          await row(step).click();
          await expect(page.locator(".nna-picture .lit, .nna-picture .ruler-lit")).not.toHaveCount(0);
          await reason(other).click();
          await expect(page.getByText(NOT_THIS[other])).toBeVisible();
          await snap(page, `Q${hasTouch ? "phone" : "lap"}-${level}${i}a`);
          await reason(slip).click();
          const { why, fix } = explain(p);
          await expect(page.getByText(why)).toBeVisible();
          await expect(page.getByText(fix)).toBeVisible();
          await expect(row(step)).toContainText("The mistake");
          await snap(page, `Q${hasTouch ? "phone" : "lap"}-${level}${i}b`);
          if (i < 3) await next(page);
        }
        expect(seen.errors).toEqual([]);
      });
  });

test("a finished parallel line stays right, and C can't be dragged across the line", async ({ page }) => {
  const seed = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20].find(
    (n) => practice.generate({ seed: n, level: 3, count: 1, mode: "solve" })[0].task === "parallel",
  );
  const [p] = await openSet(page, "solve", 1, seed, 3);
  await construct(page, p, (at) => page.mouse.click(...at));
  await expect(verdict(page)).toHaveText("Correct!");
  const [a, b, c] = p.points;
  const share = 2 * ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  const long = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
  const across = [c[0] + (share * (b[1] - a[1])) / long, c[1] - (share * (b[0] - a[0])) / long] as const;
  const [from, to] = [await onPage(page, c), await onPage(page, across)];
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 25 });
  await page.mouse.up();
  // While something is being moved, only the points that can move are there to choose.
  await press(page, "Compass");
  const names = ["Point A", "Point B", "Point C", "Point D"];
  const [A, B, C, D] = await Promise.all(names.map((n) => middleOf(spot(page, n))));
  const turn = (q: XY) => (B[0] - A[0]) * (q[1] - A[1]) - (B[1] - A[1]) * (q[0] - A[0]);
  expect(Math.hypot(C[0] - from[0], C[1] - from[1])).toBeGreaterThan(20);
  // On the side it began on, and D is as far from the line as C is.
  expect(turn(C) * turn(from)).toBeGreaterThan(0);
  expect(Math.abs(turn(C) - turn(D)) / Math.hypot(B[0] - A[0], B[1] - A[1])).toBeLessThan(2);
});

/** Uses a page with the keyboard alone. */
const keys = (page: Page) => {
  const reach = async (target: Locator, back = false) => {
    for (let i = 0; i < 60; i++) {
      if (await target.evaluate((el) => el === document.activeElement)) return;
      await page.keyboard.press(back ? "Shift+Tab" : "Tab");
    }
    throw new Error("The keyboard can't get there");
  };
  /** Goes to a place on the page with the arrow keys, and chooses what's there. */
  const chooseAt = async (where: () => Promise<XY>) => {
    const inBoard = await page.evaluate(() => document.activeElement?.classList.contains("ruler-spot"));
    if (!inBoard) await reach(page.locator('.ruler-spot[tabindex="0"]'), true);
    for (let i = 0; i < 40; i++) {
      // Measured each time, since reaching a point can scroll the page.
      const [to, from] = [await where(), await middleOf(page.locator(".ruler-spot:focus"))];
      const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
      if (Math.abs(dx) + Math.abs(dy) < 4) return page.keyboard.press("Enter");
      const [across, down] = [dx > 0 ? "ArrowRight" : "ArrowLeft", dy > 0 ? "ArrowDown" : "ArrowUp"];
      await page.keyboard.press(Math.abs(dx) > Math.abs(dy) === i % 4 < 3 ? across : down);
    }
    throw new Error("The arrow keys can't get there");
  };
  const choose = async (name: string | RegExp) => chooseAt(() => middleOf(spot(page, name).last()));
  const pressKey = async (name: string | RegExp) => {
    await reach(page.getByRole("button", { name }));
    await page.keyboard.press("Enter");
  };
  return { choose, chooseAt, pressKey };
};

test("practice with the keyboard alone, with a hint", async ({ page }) => {
  const first = (seed: number) => practice.generate({ seed, level: 1, count: 1, mode: "solve" })[0].task;
  await openSet(
    page,
    "solve",
    1,
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].find((n) => first(n) === "copy"),
  );
  const { choose, pressKey } = keys(page);
  await pressKey(S.hint);
  await expect(page.getByText(P.tasks.copy.hints[0])).toBeVisible();
  for (const name of ["Point A", "Point B", "Point C"]) await choose(name);
  await pressKey(/^Keep the width/);
  await pressKey(WHOLE);
  await pressKey(P.done);
  // The crossing on the side toward D.
  const [c, d] = [await middleOf(spot(page, "Point C")), await middleOf(spot(page, "Point D"))];
  const up = Math.abs(d[1] - c[1]) > Math.abs(d[0] - c[0]);
  await choose(up ? (d[1] < c[1] ? /^Upper: / : /^Lower: /) : d[0] > c[0] ? /^Right: / : /^Left: /);
  await expect(verdict(page)).toHaveText("Correct!");
});

test("a square in a circle with the keyboard alone, and the tool that halves a length", async ({ page }) => {
  const first = (n: number) => practice.generate({ seed: n, level: 4, count: 1, mode: "solve" })[0].task;
  const seed = Array.from({ length: 40 }, (_, n) => n).find((n) => first(n) === "square");
  const [p] = await openSet(page, "solve", 1, seed, 4);
  const { chooseAt, pressKey } = keys(page);
  const { steps, answer } = examples.solve(p) as Built;
  const figure = draw(startFor(p), steps);
  const go = async (id: number) => {
    const thing = figure[id];
    if (thing?.kind !== "point") throw new Error("Not a point");
    await chooseAt(() => onPage(page, thing.at));
  };
  for (const step of steps) {
    if (step.make !== "line" && step.make !== "halve") continue;
    await pressKey(step.make === "line" ? "Line" : "Halve a length");
    for (const id of step.make === "line" ? step.through : step.between) await go(id);
  }
  await pressKey(P.done);
  for (const id of answer) await go(id);
  await expect(verdict(page)).toHaveText("Correct!");
});

test("problems open from the last part of Learn and from links, unscored", async ({ page }) => {
  const link = (problem: string) =>
    `${PRACTICE_SITE}/#/v/no-numbers-allowed?s=${lz.compressToEncodedURIComponent(JSON.stringify({ v: 1, p: { problem }, lock: ["*"] }))}`;
  const [build] = practice.generate({ seed: 9, level: 1, count: 1, mode: "solve" }) as BuildProblem[];
  const [review] = practice.generate({ seed: 9, level: 1, count: 1, mode: "spot" }) as ReviewProblem[];
  await page.goto(link(writeProblem(build)));
  await expect(page.getByRole("heading", { name: P.tasks[build.task].ask })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: S.problem.make })).toHaveCount(0); // the link is locked
  await construct(page, build, (at) => page.mouse.click(...at));
  await expect(page.getByText(S.problem.right)).toBeVisible();
  await page.goto(link(writeProblem(review)));
  await expect(page.getByText(P.reviews[review.task].given)).toBeVisible();
  await page.goto(link('{"kind":"build","task":"equal","points":[[0,0],[0,0]]}'));
  await expect(page.getByText(S.problem.locked)).toBeVisible();

  await page.goto("about:blank");
  await open(page);
  for (let i = PARTS.indexOf("circles"); i < PARTS.length - 1; i++) await press(page, S.skip);
  await press(page, S.ways.spot);
  await press(page, S.problem.make);
  await expect(page.getByText("Watch each step. One of them has a mistake.")).toBeVisible();
  await snap(page, "try");
  await press(page, S.problem.backToTour);
  await expect(page.getByRole("heading", { name: S.names.ask })).toBeVisible();
});
