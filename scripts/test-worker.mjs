#!/usr/bin/env node
// Runs the relay's and class server's integration tests against the Cloudflare Worker, on this computer (no
// account needed).
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { root, startLocalWorker } from "./local-worker.mjs";

const state = mkdtempSync(join(tmpdir(), "worker-test-"));
let status = 1;
let worker;
try {
  worker = await startLocalWorker({ state });
  const vitest = [join(root, "node_modules/vitest/vitest.mjs"), "run", "relay", "server", "scripts/trial"];
  // Not spawnSync: the pretend Access runs in this process and has to keep answering.
  const tests = spawn(process.execPath, vitest, {
    cwd: root,
    stdio: "inherit",
    timeout: 60_000,
    env: { ...process.env, WORKER_RELAY: worker.workerUrl.replace("http", "ws"), WORKER_CLASS: worker.url },
  });
  status = (await new Promise((done) => tests.once("exit", done))) ?? 1;
  if (status) console.error(worker.log());
} catch (e) {
  console.error(e.message);
} finally {
  await worker?.stop();
  rmSync(state, { recursive: true, force: true });
}
process.exit(status);
