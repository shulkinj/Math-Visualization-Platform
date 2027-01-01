#!/usr/bin/env node
// `npm run reports`: shows the bug reports sent from the private test site, newest first.
// `npm run reports live` shows the ones from numinamath.org.
// `npm run reports local` shows the ones from `npm run class:dev` on this computer.
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const env = process.argv[2] ?? "staging";
if (!["live", "staging", "local"].includes(env)) {
  console.error("Say which copy of the site: npm run reports live, staging or local");
  process.exit(1);
}
const where = env === "local" ? ["--local", "--persist-to", join(root, ".wrangler/class-local")] : ["--remote"];
const query = "SELECT section, item, comment, at FROM bug_reports ORDER BY at DESC LIMIT 200";
const bin = join(root, "node_modules/wrangler/bin/wrangler.js");
const run = spawnSync(
  process.execPath,
  [bin, "d1", "execute", "CLASS_DB", `--env=${env === "live" ? "" : env}`, ...where, "--json", "--command", query],
  { cwd: root, encoding: "utf8", env: { ...process.env, WRANGLER_SEND_METRICS: "false" } },
);
if (run.status !== 0) {
  console.error(`The reports couldn't be read.\n${run.stdout}${run.stderr}`);
  process.exit(1);
}
const reports = JSON.parse(run.stdout)[0].results;
for (const { section, item, comment, at } of reports)
  console.log(
    `${new Date(at).toLocaleString()}  ${section}${item ? ` / ${item}` : ""}\n  ${comment.replace(/\n/g, "\n  ")}\n`,
  );
console.log(`${reports.length} ${reports.length === 1 ? "report" : "reports"}`);
