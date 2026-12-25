#!/usr/bin/env node
// Runs a TypeScript file's `main(root, args)` with the same module loading the site uses, so scripts can
// share its code (including the auto-discovered games). Usage: node scripts/run-ts.mjs <file.ts> [args...]
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const [file, ...args] = process.argv.slice(2);
const vite = await createServer({
  root,
  configFile: false,
  logLevel: "warn",
  appType: "custom",
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
try {
  const { main } = await vite.ssrLoadModule(`/${file}`);
  await main(root, args);
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  if (process.exitCode || file !== "relay/local.ts") await vite.close();
}
