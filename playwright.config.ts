import { defineConfig } from "@playwright/test";

/** The first of three ports. Set E2E_PORT if another copy of the project is testing at the same time. */
const PORT = Number(process.env.E2E_PORT ?? 8797);

/** Class mode with the pretend sign-in, on the Cloudflare Worker. */
export const CLASS_SITE = `http://127.0.0.1:${PORT + 1}`;
/** The school-network server, which has games but no class mode. */
export const LOCAL_SITE = `http://127.0.0.1:${PORT + 2}`;
/**
 * The development site, the only one with the page for trying practice sets. Vite allows one per project, so if
 * `npm run dev` is already running, use that: `PRACTICE_SITE=http://localhost:5173 npm run test:e2e`.
 */
const RUNNING = process.env.PRACTICE_SITE;
export const PRACTICE_SITE = RUNNING ?? `http://localhost:${PORT}`;

/** Browser tests, in the Google Chrome already on this computer. `npm run test:e2e` builds the site first. */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: 4, // more made tests time out when the computer was busy
  reporter: "list",
  outputDir: "node_modules/.tmp/e2e",
  use: { channel: "chrome", viewport: { width: 1366, height: 768 } }, // a school Chromebook
  webServer: [
    {
      command: "node scripts/class-dev.mjs --fresh",
      url: `${CLASS_SITE}/api/health`,
      env: { PORT: String(PORT + 1) },
      gracefulShutdown: { signal: "SIGTERM", timeout: 8000 },
      timeout: 60_000,
    },
    {
      command: "node scripts/run-ts.mjs relay/local.ts",
      url: LOCAL_SITE,
      env: { PORT: String(PORT + 2) },
      timeout: 30_000,
    },
    ...(RUNNING
      ? []
      : [
          {
            command: `node node_modules/vite/bin/vite.js --port ${PORT} --strictPort`,
            url: PRACTICE_SITE,
            timeout: 30_000,
          },
        ]),
  ],
});
