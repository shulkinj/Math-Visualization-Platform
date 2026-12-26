// Runs the Cloudflare Worker on this computer (no account needed), with class mode, an empty local database and
// a pretend Cloudflare Access in front.
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { AUDIENCE, startPretendAccess, TEACHER } from "./pretend-access.mjs";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const wranglerBin = join(root, "node_modules/wrangler/bin/wrangler.js");
const env = { ...process.env, WRANGLER_SEND_METRICS: "false", CI: "1" };

const freePort = () =>
  new Promise((resolve) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });

/** `state` is the folder for the database. `port` is any free one unless given. */
export async function startLocalWorker({ state, port }) {
  if (!existsSync(join(root, "dist/index.html"))) throw new Error("Build the site first: npm run build");

  const migrate = spawnSync(
    process.execPath,
    [wranglerBin, "d1", "migrations", "apply", "CLASS_DB", "--local", "--env", "local", "--persist-to", state],
    { cwd: root, env, encoding: "utf8" },
  );
  if (migrate.status !== 0) throw new Error(`The database couldn't be set up:\n${migrate.stdout}${migrate.stderr}`);

  const workerPort = await freePort();
  const access = await startPretendAccess({ port: port ?? (await freePort()), workerPort });
  const args = ["dev", "--local", "--env", "local", "--ip", "127.0.0.1", "--port", String(workerPort)];
  args.push("--inspector-port", String(await freePort()), "--persist-to", state);
  const vars = {
    ACCESS_TEAM_DOMAIN: access.issuer,
    ACCESS_AUD: AUDIENCE,
    TEACHER_EMAILS: TEACHER,
    CARD_KEY: "made-up-key-for-this-computer-only",
  };
  for (const [name, value] of Object.entries(vars)) args.push("--var", `${name}:${value}`);
  const wrangler = spawn(process.execPath, [wranglerBin, ...args], {
    cwd: root,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  for (const s of [wrangler.stdout, wrangler.stderr]) s.on("data", (d) => (log = (log + d).slice(-20_000)));

  const stop = async () => {
    const gone = new Promise((r) => (wrangler.exitCode === null ? wrangler.once("exit", r) : r()));
    wrangler.kill();
    await Promise.race([gone, new Promise((r) => setTimeout(r, 5000))]);
    await access.stop();
  };
  const end = Date.now() + 40_000;
  for (;;) {
    const up = await fetch(`http://127.0.0.1:${workerPort}/`).then(
      (r) => r.ok,
      () => false,
    );
    if (up) return { url: access.issuer, workerUrl: `http://127.0.0.1:${workerPort}`, log: () => log, stop };
    if (wrangler.exitCode !== null || Date.now() > end) {
      await stop();
      throw new Error(`wrangler dev didn't start:\n${log}`);
    }
    await new Promise((r) => setTimeout(r, 200));
  }
}
