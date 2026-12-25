import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test } from "@playwright/test";
import { build } from "vite";

test("an exported file opens from disk with no internet", async ({ browser }) => {
  const dir = mkdtempSync(join(tmpdir(), "export-"));
  process.env.STANDALONE_ID = "flip-quest";
  const node = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    await build({ configFile: "vite.standalone.config.ts", logLevel: "silent", build: { outDir: dir } });
    const page = await (await browser.newContext({ offline: true })).newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(pathToFileURL(join(dir, "index.html")).href);
    await expect(page.locator(".viewer h1")).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    process.env.NODE_ENV = node;
    delete process.env.STANDALONE_ID;
    rmSync(dir, { recursive: true, force: true });
  }
});
