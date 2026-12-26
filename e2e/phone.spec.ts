import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { LOCAL_SITE } from "../playwright.config";
import { watch } from "./watch";

/** Activities on an upright phone. This is Chrome at phone size: Safari has to be checked by hand. */
test.use({ viewport: { width: 390, height: 664 }, hasTouch: true });

const folder = join(import.meta.dirname, "../src/visualizations");
const ids = readdirSync(folder).filter((id) => !id.startsWith("_") && existsSync(join(folder, id, "index.tsx")));
const links = JSON.parse(readFileSync(join(import.meta.dirname, "../src/core/frozenLinks.json"), "utf8")) as {
  id: string;
  plain: string;
}[];

for (const id of ids)
  test(`${id} fills the screen, with its options folded away`, async ({ page }) => {
    const seen = watch(page);
    await page.goto(`${LOCAL_SITE}/#/v/${id}`);
    const stage = page.locator(".stage.tall");
    await expect(stage).toBeVisible();
    const before = (await stage.boundingBox())!;
    expect(before.width).toBeGreaterThan(380);
    expect(before.height).toBeGreaterThan(600);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

    const options = page.getByRole("complementary", { name: "Options" });
    await expect(options).toBeHidden();
    await page.getByRole("button", { name: "Options", exact: true }).click();
    await expect(options).toBeVisible();
    await expect(options.getByText("Share with students")).toBeVisible();
    // It slides over the activity, which doesn't change size.
    expect(await stage.boundingBox()).toEqual(before);
    await page.getByRole("button", { name: "Hide options" }).click();
    await expect(options).toBeHidden();
    expect(seen.errors).toEqual([]);
  });

test("a new student link leaves the options out unless the teacher gives them", async ({ page }) => {
  const make = async () => {
    await page.goto(`${LOCAL_SITE}/#/v/tile-rectangles`);
    await page.reload();
    await page.getByRole("button", { name: "Options", exact: true }).click();
  };
  const link = async () => {
    await page
      .getByRole("button", { name: /copy|link/i })
      .first()
      .click();
    return page.evaluate(() => (window as unknown as { copied: string }).copied);
  };
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (t: string) => void ((window as unknown as { copied: string }).copied = t) },
    });
  });
  const toggle = page.getByRole("button", { name: "Options", exact: true });

  await make();
  const without = await link();
  await make();
  await page.getByLabel("Give students the options").check();
  const withOptions = await link();

  await page.goto(without);
  await page.reload();
  await expect(page.locator(".stage")).toBeVisible();
  await expect(toggle).toBeHidden();
  await page.goto(withOptions);
  await page.reload();
  await expect(toggle).toBeVisible();
});

test("a link sent before still has its options", async ({ page }) => {
  const { plain } = links.find((l) => l.id === "tile-rectangles")!;
  await page.goto(`${LOCAL_SITE}/#/v/tile-rectangles?s=${plain}`);
  await expect(page.getByRole("button", { name: "Options", exact: true })).toBeVisible();
});

test("tiles can be dragged up from the tray, and zoomed", async ({ page }) => {
  await page.goto(`${LOCAL_SITE}/#/v/tile-rectangles`);
  const board = (await page.locator(".tb-svg").boundingBox())!;
  const from = (await page.locator(".tb-tray-item").first().boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(board.x + 180, board.y + 150, { steps: 6 });
  await page.mouse.up();
  const tile = page.locator(".tb-tile[role=button]");
  await expect(tile).toHaveCount(1);
  const small = (await tile.boundingBox())!;
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect.poll(async () => (await tile.boundingBox())!.width).toBeGreaterThan(small.width * 1.1);
});

test("nothing that pops up moves the tiles, and it can be folded away", async ({ page }) => {
  await page.goto(`${LOCAL_SITE}/#/v/tile-rectangles`);
  const board = page.locator(".tb-svg");
  const corner = page.locator(".tb-tile[role=button]").first();

  // Level 1 of the challenge: 2x + 4.
  await page.getByRole("tab", { name: "Challenge" }).click();
  await expect(page.getByText("No big square yet.")).toBeVisible();
  const before = await board.boundingBox();
  await page.getByRole("button", { name: "Hint", exact: true }).click();
  await expect(page.getByText(/^Start with the/)).toBeVisible();
  expect(await board.boundingBox()).toEqual(before);
  await page.getByRole("button", { name: "Hide hint" }).click();
  await expect(page.getByText(/^Start with the/)).toBeHidden();

  /** Drags a tile's middle to a spot measured in unit squares from the corner, which is 80px or 3 units in. */
  const put = async (kind: number, x: number, y: number) => {
    const from = (await page.locator(".tb-tray-item").nth(kind).locator("rect").first().boundingBox())!;
    const at = await page.evaluate(
      ([x, y]) => {
        const m = document.querySelector<SVGSVGElement>(".tb-svg")!.getScreenCTM()!;
        const u = m.a * 40;
        return { x: m.e + Math.max(3 * u, 80) + x * u, y: m.f + Math.max(2.1 * u, 48) + y * u };
      },
      [x, y],
    );
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(at.x, at.y, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(150);
  };
  for (const y of [0, 1]) await put(1, 2.5, y + 0.5);
  const placed = (await corner.boundingBox())!;
  for (const y of [0, 1]) for (const x of [5, 6]) await put(2, x + 0.5, y + 0.5);
  await expect(page.locator(".tr-walk")).toBeVisible();
  expect(await board.boundingBox()).toEqual(before);
  const now = (await corner.boundingBox())!;
  expect(now.x).toBeCloseTo(placed.x, 0);
  expect(now.width).toBeCloseTo(placed.width, 0);
  await page.getByRole("button", { name: "Hide questions" }).click();
  await expect(page.locator(".tr-walk")).toBeHidden();
  await page.getByRole("button", { name: "Show questions" }).click();
  await expect(page.locator(".tr-walk")).toBeVisible();
});
