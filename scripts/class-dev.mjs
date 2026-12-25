#!/usr/bin/env node
// `npm run class:dev`: class mode on this computer, with made-up accounts. Its database is kept in .wrangler/,
// which git ignores. With `npm run dev` running too, http://localhost:5173 uses it.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { root, startLocalWorker } from "./local-worker.mjs";

const port = Number(process.env.PORT ?? 8788);
// The browser tests start from an empty database each time.
const fresh = process.argv.includes("--fresh");
const state = fresh ? mkdtempSync(join(tmpdir(), "class-dev-")) : join(root, ".wrangler/class-local");
try {
  const worker = await startLocalWorker({ state, port });
  console.log(`
Class mode is running on this computer.

  Teacher:  ${worker.url}/#/teach

Use made-up students only. Press Ctrl+C to stop.`);
  await new Promise((stop) => ["SIGINT", "SIGTERM"].forEach((s) => process.once(s, stop)));
  await worker.stop();
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  if (fresh) rmSync(state, { recursive: true, force: true });
}
process.exit();
