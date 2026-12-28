import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, type Page, test } from "@playwright/test";
import { build } from "vite";
import { PRACTICE_SITE } from "../playwright.config";
import { watch } from "./watch";

const block = (page: Page) => page.getByTestId("block");
const stat = (page: Page, name: string) => page.locator(`[data-stat="${name}"]`);
const number = async (page: Page, name: string) => Number((await stat(page, name).innerText()).replace(/\D/g, ""));

async function open(page: Page, renderer = "webgl") {
  await page.goto(`${PRACTICE_SITE}/#/engine3d-lab`);
  await expect(stat(page, "Drawing with")).toHaveText(renderer);
}

/** Standing to lying, lying to standing, and lying to lying (a sideways roll), in all four directions. */
async function rollEveryWay(page: Page) {
  const steps: [string, string][] = [
    ["Up", "lying, center (2, 3.5)"],
    ["Right", "lying, center (3, 3.5)"],
    ["Left", "lying, center (2, 3.5)"],
    ["Down", "standing, center (2, 2)"],
    ["Down", "lying, center (2, 0.5)"],
    ["Up", "standing, center (2, 2)"],
    ["Left", "lying, center (0.5, 2)"],
    ["Up", "lying, center (0.5, 3)"],
    ["Down", "lying, center (0.5, 2)"],
    ["Right", "standing, center (2, 2)"],
    ["Right", "lying, center (3.5, 2)"],
    ["Left", "standing, center (2, 2)"],
  ];
  for (const [key, expected] of steps) {
    await page.getByRole("button", { name: "Roll " + key.toLowerCase() }).click();
    await expect(block(page)).toHaveText(expected);
    await page.waitForTimeout(600); // the whole move
  }
  // Every one of them played to its end.
  await expect(page.getByTestId("log").locator("li")).toHaveText(
    ["finished", "land", "finished", "land", "finished", "land"].map((x) => new RegExp(x)),
  );
}

for (const flat of [false, true])
  test(`the block rolls every way in ${flat ? "the flat fallback" : "3D"}`, async ({ page }) => {
    const seen = watch(page);
    await open(page);
    if (flat) await page.getByLabel("2D fallback").check();
    await expect(stat(page, "Drawing with")).toHaveText(flat ? "2d (chosen)" : "webgl");
    await rollEveryWay(page);
    expect(seen.errors).toEqual([]);
  });

test("arrows go the way they point when the camera has turned, and clicks find their tile", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "90°" }).click();
  await page.waitForTimeout(1200);
  await page.keyboard.press("ArrowUp"); // west
  await expect(block(page)).toHaveText("lying, center (0.5, 2)");
  await page.getByRole("button", { name: "0°", exact: true }).click();
  await page.getByLabel("Camera").selectOption("Straight down");
  await page.waitForTimeout(1200);
  const box = (await page.locator(".stage3d").boundingBox())!;
  await page.mouse.click(box.x + box.width / 2 + 5, box.y + box.height / 2 - 5);
  await expect(page.getByTestId("picked")).toHaveText("Clicked (6, 6)");
});

test("bumps, falls and docks fire their cues", async ({ page }) => {
  await open(page);
  for (const name of ["bump", "fall", "dock"]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(page.getByTestId("log")).toContainText(`${name} at`);
  }
});

test("closing a stage frees everything it used", async ({ page }) => {
  const seen = watch(page);
  await open(page);
  await page.getByRole("button", { name: "Open and close 20 times" }).click();
  await expect(page.getByTestId("report")).toHaveText("Closed 20 times. Left behind: 0 geometries and textures.", {
    timeout: 25_000,
  });
  // More than 16 open contexts would make Chrome complain and drop the oldest.
  expect(seen.errors).toEqual([]);
});

test("adding and removing viewports reuses what's there", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Four boards" }).click();
  await expect.poll(() => number(page, "Geometries")).toBeGreaterThan(8);
  const held = async () => [await number(page, "Geometries"), await number(page, "Textures")];
  // Quality is fixed, because shadows would come and go with it.
  await page.getByLabel("Quality").selectOption("medium");
  await page.waitForTimeout(1200);
  const before = await held();
  for (let i = 0; i < 8; i++)
    for (const n of ["1", "4"]) {
      await page.getByRole("button", { name: n, exact: true }).click();
      await page.waitForTimeout(120);
    }
  await page.waitForTimeout(1200);
  expect(await held()).toEqual(before);
});

test("four boards run by themselves, and one can be brought forward", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Four boards" }).click();
  await expect(page.locator(".stage3d canvas")).toHaveCount(1);
  for (const pod of ["A", "B", "C", "D"]) await expect(page.getByTestId(`fps Pod ${pod}`)).not.toHaveText("0 fps");
  await page.getByRole("button", { name: "Pod C" }).click();
  await page.getByLabel("Draw the small ones 5 times a second").check();
  await expect(page.getByTestId("fps Pod A")).toHaveText(/^[3-6] fps$/);
  await expect(page.getByTestId("fps Pod C")).toHaveText(/^\d\d+ fps$/);
  const width = async (pod: string) => (await page.locator(".stage3d-panel", { hasText: pod }).boundingBox())!.width;
  expect(await width("Pod C")).toBeGreaterThan(2 * (await width("Pod A")));
  await page.getByLabel("2D fallback").check();
  await expect(page.locator(".stage3d canvas")).toHaveCount(4);
});

test("a lost graphics context comes back, or gives way to 2D", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "lose WebGL for a moment" }).click();
  await page.waitForTimeout(1500);
  await page.keyboard.press("ArrowUp");
  await expect(page.getByTestId("log")).toContainText("land at");
  await expect(stat(page, "Drawing with")).toHaveText("webgl");
  await page.getByRole("button", { name: "lose it for good" }).click();
  await expect(stat(page, "Drawing with")).toHaveText("2d (the graphics driver stopped)", { timeout: 8000 });
  await page.keyboard.press("ArrowDown");
  await expect(block(page)).toHaveText("standing, center (2, 2)");
});

test("without WebGL, or with only a software one, it draws in 2D", async ({ browser }) => {
  for (const [device, why] of [
    [null, "WebGL isn't available"],
    ["Google SwiftShader", "no graphics card is available"],
  ]) {
    const page = await browser.newPage();
    await page.addInitScript((name) => {
      const real = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
        if (kind.startsWith("webgl") && !name) return null;
        const context = (real as (...a: unknown[]) => RenderingContext | null).call(this, kind, ...rest);
        if (kind.startsWith("webgl") && context) (context as WebGL2RenderingContext).getParameter = () => name;
        return context;
      } as typeof real;
    }, device);
    await open(page, `2d (${why})`);
    await page.close();
  }
});

test("reduced motion makes moves short", async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: "reduce" })).newPage();
  await open(page);
  await page.keyboard.press("ArrowUp");
  // The roll takes 0.32 s, so 0.15 of that.
  await expect(page.getByTestId("log")).toContainText("land at 0.05 s");
});

/** Every frame Chrome shows while `during` runs: how much of the stage is white in the worst of them. */
async function whitest(page: Page, during: () => Promise<void>): Promise<number> {
  const cdp = await page.context().newCDPSession(page);
  const frames: string[] = [];
  cdp.on("Page.screencastFrame", ({ data, sessionId }) => {
    frames.push(data);
    void cdp.send("Page.screencastFrameAck", { sessionId });
  });
  await cdp.send("Page.startScreencast", { format: "png" });
  await during();
  await cdp.send("Page.stopScreencast");
  expect(frames.length).toBeGreaterThan(5);
  return page.evaluate(async (list) => {
    let worst = 0;
    for (const data of list) {
      const image = new Image();
      image.src = "data:image/png;base64," + data;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 40;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(image, image.width * 0.1, image.height * 0.3, image.width * 0.5, image.height * 0.5, 0, 0, 40, 40);
      const pixels = ctx.getImageData(0, 0, 40, 40).data;
      let white = 0;
      for (let i = 0; i < pixels.length; i += 4) if (Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) > 230) white++;
      worst = Math.max(worst, white / 1600);
    }
    return worst;
  }, frames);
}

test("a game goes on, in 2D, while the graphics are lost, and never turns white", async ({ page }) => {
  const seen = watch(page);
  await open(page);
  const worst = await whitest(page, async () => {
    for (let i = 0; i < 3; i++) {
      await page.getByRole("button", { name: "lose WebGL for a moment" }).click();
      // The 2D canvas joins the hidden WebGL one.
      await page.waitForFunction(() => document.querySelectorAll(".stage3d canvas").length === 2);
      await page.keyboard.press(i % 2 ? "ArrowDown" : "ArrowUp");
      await expect(page.getByTestId("log").locator("li").first()).toContainText("finished");
      await expect(page.locator(".stage3d canvas")).toHaveCount(1);
      await expect(page.locator(".stage3d canvas")).toBeVisible();
    }
  });
  expect(worst).toBeLessThan(0.5);
  await page.getByRole("button", { name: "Open and close 20 times" }).click();
  await expect(page.getByTestId("report")).toHaveText("Closed 20 times. Left behind: 0 geometries and textures.", {
    timeout: 25_000,
  });
  expect(seen.errors).toEqual([]);
});

const GAMES = ["Block Party", "Replay", "Sealed Programs", "Mirror Maze", "Cops and Robber"];
for (const flat of [false, true])
  test(`everything the planned games need draws in ${flat ? "2D" : "3D"}`, async ({ page }) => {
    const seen = watch(page);
    await open(page);
    if (flat) await page.getByLabel("2D fallback").check();
    await page.getByRole("button", { name: "Planned games" }).click();
    for (const name of GAMES) {
      await page.getByRole("button", { name, exact: true }).click();
      await expect(page.locator(".stage3d canvas").first()).toBeVisible();
      await expect.poll(() => number(page, "Frames per second")).toBeGreaterThan(10);
      await expect(stat(page, "Drawing with")).toHaveText(flat ? "2d (chosen)" : "webgl");
    }
    expect(seen.errors).toEqual([]);
  });

test("a corner of a solid can be clicked, from any side", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Planned games" }).click();
  await page.getByRole("button", { name: "Cops and Robber" }).click();
  await page.waitForTimeout(500);
  const box = (await page.locator(".stage3d").boundingBox())!;
  // Turns it right around, then tries a grid of clicks until one lands on a yellow corner.
  await page.mouse.move(box.x + 100, box.y + 40);
  await page.mouse.down();
  await page.mouse.move(box.x + 500, box.y + 60, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByTestId("entity")).toHaveText("Robber on corner 0");
  for (let i = 0; i < 400; i++) {
    await page.mouse.click(
      box.x + box.width * (0.25 + 0.025 * (i % 20)),
      box.y + box.height * (0.1 + 0.04 * Math.floor(i / 20)),
    );
    if ((await page.getByTestId("entity").innerText()) !== "Robber on corner 0") return;
  }
  throw new Error("No click found a corner");
});

test("the lab works as one file, opened from disk, and asks the network for nothing", async ({ browser }) => {
  const dir = mkdtempSync(join(tmpdir(), "lab-"));
  const env = { id: process.env.STANDALONE_ID, node: process.env.NODE_ENV };
  process.env.STANDALONE_ID = "engine3d-lab";
  process.env.NODE_ENV = "production";
  try {
    await build({ configFile: "vite.standalone.config.ts", logLevel: "silent", build: { outDir: dir } });
    expect(readdirSync(dir)).toEqual(["index.html"]);
    expect(readFileSync(join(dir, "index.html"), "utf8")).not.toMatch(/(src|href)=["']https?:|url\(["']?https?:/);
    const page = await (await browser.newContext({ offline: true })).newPage();
    const seen = watch(page);
    await page.goto(pathToFileURL(join(dir, "index.html")).href);
    await expect(stat(page, "Drawing with")).toHaveText("webgl");
    await page.keyboard.press("ArrowUp");
    await expect(page.getByTestId("log")).toContainText("land at");
    await page.getByRole("button", { name: "Four boards" }).click();
    await expect(page.getByTestId("fps Pod D")).not.toHaveText("0 fps");
    expect(seen.requests.filter((r) => !/^(file|data|blob):/.test(r))).toEqual([]);
    expect(seen.errors).toEqual([]);
  } finally {
    if (env.id === undefined) delete process.env.STANDALONE_ID;
    else process.env.STANDALONE_ID = env.id;
    process.env.NODE_ENV = env.node;
    rmSync(dir, { recursive: true, force: true });
  }
});
