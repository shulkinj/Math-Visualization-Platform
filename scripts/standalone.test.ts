import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/** A standalone export must stay a plain offline page: nothing from the multiplayer platform or class mode may end up in it. */
describe("standalone export of function-explorer", () => {
  let dir = "";
  let html = "";

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), "standalone-"));
    const env = { id: process.env.STANDALONE_ID, node: process.env.NODE_ENV };
    process.env.STANDALONE_ID = "function-explorer";
    process.env.NODE_ENV = "production";
    try {
      await build({ configFile: "vite.standalone.config.ts", logLevel: "silent", build: { outDir: dir } });
    } finally {
      if (env.id === undefined) delete process.env.STANDALONE_ID;
      else process.env.STANDALONE_ID = env.id;
      process.env.NODE_ENV = env.node;
    }
    html = readFileSync(join(dir, "index.html"), "utf8");
  }, 60_000);

  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("is one file that contains the visualization", () => {
    expect(readdirSync(dir)).toEqual(["index.html"]);
    expect(html).toContain("Show tangent line");
  });

  it.each(["WebSocket", "BroadcastChannel", "hostKey", "/relay/", "wss:", "Slope Snipers", "/api/", "/auth/", "x-class-mode", "/teach", "set-player", "dev/practice", "WebGLRenderer", "3D engine lab"])("has no %s", (word) => {
    expect(html.includes(word)).toBe(false);
  });
});
