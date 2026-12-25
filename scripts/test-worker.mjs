#!/usr/bin/env node
// Runs the relay's integration tests against the Cloudflare Worker, on this computer (no account needed).
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
if (!existsSync(join(root, "dist/index.html"))) {
  console.error("Build the site first: npm run build");
  process.exit(1);
}
const freePort = () =>
  new Promise((resolve) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
const port = await freePort();
const state = mkdtempSync(join(tmpdir(), "worker-test-"));
const wrangler = spawn(
  process.execPath,
  [
    join(root, "node_modules/wrangler/bin/wrangler.js"),
    "dev",
    "--local",
    "--ip",
    "127.0.0.1",
    "--port",
    String(port),
    "--inspector-port",
    String(await freePort()),
    "--persist-to",
    state,
  ],
  { cwd: root, env: { ...process.env, WRANGLER_SEND_METRICS: "false", CI: "1" }, stdio: ["ignore", "pipe", "pipe"] },
);
let log = "";
for (const s of [wrangler.stdout, wrangler.stderr]) s.on("data", (d) => (log += d));

let status = 1;
try {
  const base = `127.0.0.1:${port}`;
  const end = Date.now() + 40_000;
  for (;;) {
    if (wrangler.exitCode !== null || Date.now() > end) throw new Error(`wrangler dev didn't start:\n${log}`);
    if (
      await fetch(`http://${base}/`).then(
        (r) => r.ok,
        () => false,
      )
    )
      break;
    await new Promise((r) => setTimeout(r, 200));
  }
  const result = spawnSync(process.execPath, [join(root, "node_modules/vitest/vitest.mjs"), "run", "relay"], {
    cwd: root,
    stdio: "inherit",
    timeout: 60_000,
    env: { ...process.env, WORKER_RELAY: `ws://${base}` },
  });
  status = result.status ?? 1;
  if (status) console.error(log);
} catch (e) {
  console.error(e.message);
} finally {
  wrangler.kill();
  await Promise.race([new Promise((r) => wrangler.once("exit", r)), new Promise((r) => setTimeout(r, 5000))]);
  rmSync(state, { recursive: true, force: true });
}
process.exit(status);
