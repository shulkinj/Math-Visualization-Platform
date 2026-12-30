/**
 * `npm run perf`: whether Learn scrolls smoothly on a slow computer while its pictures play. It takes about a minute,
 * and it isn't part of `npm test`, because the numbers depend on the computer. Close other programs first.
 *
 * In Chrome, with the processor slowed 4 times, it scrolls down and back in 5 seconds. The limits compare the page with
 * the same one under reduced motion, both with the background still. The background's own share is only reported.
 */
import { spawn } from "node:child_process";
import { chromium } from "@playwright/test";

const PORT = 8794;
const SITE = `http://127.0.0.1:${PORT}`;
const SLOWDOWN = 4;
const SCROLL_MS = 5000;
/** 95% of frames within 20 ms, no task over 50 ms, and at most 25 points more main-thread time than when still. */
const LIMITS = { frame: 20, task: 50, extra: 25 };

const PAGES = [
  {
    name: "Learn's first page, on a phone",
    path: "/?scene=klein#/",
    ready: ".subject-card",
    screen: { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true },
  },
  {
    name: "Algebra with every unit open, at 1366 x 768",
    path: "/?scene=klein#/?subject=algebra",
    ready: ".units-all",
    openAll: true,
    screen: { viewport: { width: 1366, height: 768 } },
  },
];

async function measure(browser, { path, ready, openAll, screen }, { reduced = false, background = false }) {
  const context = await browser.newContext({ ...screen, reducedMotion: reduced ? "reduce" : "no-preference" });
  const page = await context.newPage();
  await page.goto(SITE + path);
  await page.locator(ready).first().waitFor();
  if (openAll) await page.getByRole("button", { name: "Open all" }).click();
  if (!reduced && !background) await page.getByRole("button", { name: "Pause the background animation" }).click();
  await page.waitForTimeout(2000); // a paused background settles
  const chrome = await context.newCDPSession(page);
  await chrome.send("Emulation.setCPUThrottlingRate", { rate: SLOWDOWN });
  await chrome.send("Performance.enable");
  const busy = async () =>
    (await chrome.send("Performance.getMetrics")).metrics.find((m) => m.name === "TaskDuration").value * 1000;

  const before = await busy();
  const result = await page.evaluate(async (ms) => {
    const tasks = [];
    const long = new PerformanceObserver((list) => tasks.push(...list.getEntries().map((e) => e.duration)));
    long.observe({ type: "longtask" });
    const frames = [];
    const bottom = document.documentElement.scrollHeight - innerHeight;
    const took = await new Promise((done) => {
      let from, last;
      const step = (now) => {
        from ??= now;
        if (last !== undefined) frames.push(now - last);
        last = now;
        const u = (now - from) / ms;
        if (u >= 1) return done(now - from);
        scrollTo(0, bottom * (1 - Math.abs(1 - 2 * u)));
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    await new Promise((done) => setTimeout(done, 50));
    long.disconnect();
    return { frames, tasks, took };
  }, SCROLL_MS);
  const used = (await busy()) - before;
  await context.close();

  const sorted = result.frames.sort((a, b) => a - b);
  return {
    frames: sorted.length,
    onTime: (100 * sorted.filter((f) => f <= LIMITS.frame).length) / sorted.length,
    p95: sorted[Math.floor(sorted.length * 0.95)],
    task: Math.max(0, ...result.tasks),
    busy: (100 * used) / result.took,
  };
}

const server = spawn(process.execPath, ["scripts/run-ts.mjs", "relay/local.ts"], {
  env: { ...process.env, PORT: String(PORT) },
  stdio: "ignore",
});
let missed = 0;
try {
  for (let i = 0; ; i++) {
    if (server.exitCode !== null) throw new Error(`The site didn't start. Is something else using port ${PORT}?`);
    if (
      await fetch(SITE).then(
        (r) => r.ok,
        () => false,
      )
    )
      break;
    if (i > 100) throw new Error("The site didn't start");
    await new Promise((done) => setTimeout(done, 100));
  }
  const browser = await chromium.launch({ channel: "chrome" });
  const show = (label, r) =>
    console.log(
      `  ${label.padEnd(20)} ${r.onTime.toFixed(1).padStart(5)}% of ${r.frames} frames within ${LIMITS.frame} ms ` +
        `(95th: ${r.p95.toFixed(1)}), longest task ${r.task.toFixed(0)} ms, main thread ${r.busy.toFixed(1)}% busy`,
    );
  // One at a time, so they don't slow each other down.
  for (const p of PAGES) {
    console.log(`\n${p.name}`);
    const still = await measure(browser, p, { reduced: true });
    show("Reduced motion", still);
    const moving = await measure(browser, p, {});
    show("Pictures playing", moving);
    show("And the background", await measure(browser, p, { background: true }));
    const extra = moving.busy - still.busy;
    const checks = [
      ["95% of frames on time, with reduced motion", still.onTime >= 95],
      ["95% of frames on time", moving.onTime >= 95],
      [`no task over ${LIMITS.task} ms, with reduced motion`, still.task <= LIMITS.task],
      [`no task over ${LIMITS.task} ms`, moving.task <= LIMITS.task],
      [
        `${extra.toFixed(1)} points more main-thread time than when still (limit ${LIMITS.extra})`,
        extra <= LIMITS.extra,
      ],
    ];
    for (const [what, met] of checks) {
      console.log(`  ${met ? "✓" : "✗ MISSED:"} ${what}`);
      if (!met) missed++;
    }
  }
  await browser.close();
} finally {
  server.kill();
}
process.exitCode = missed ? 1 : 0;
