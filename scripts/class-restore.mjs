#!/usr/bin/env node
// Puts class mode's database back to an earlier moment:
//
//   node scripts/class-restore.mjs staging 2027-01-15T08:00:00Z
//
// A restore replaces the whole database, so by itself it would bring back students who were deleted since then, and
// make lost cards work again. This copies out the list of deletions and the current cards first, puts both back
// after, and then deletes those students again. Everything it copies is an id or a scrambled code.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Read before the restore. */
export const COPY = {
  deletions: "SELECT id, tenant_id, kind, at FROM deletions",
  cards: "SELECT provider, subject, tenant_id, user_id, created_at FROM identities WHERE provider = 'card'",
};

const text = (value) => {
  // Every one of these is an id or a hash. Anything else means the wrong thing was copied.
  if (!/^[\w-]{1,100}$/.test(value)) throw new Error(`"${value}" isn't an id`);
  return `'${value}'`;
};
const whole = (value) => {
  if (!Number.isSafeInteger(value)) throw new Error(`"${value}" isn't a whole number`);
  return String(value);
};

/** The SQL to run after the restore, one statement each. */
export function afterRestore({ deletions, cards }) {
  const deleted = (kind) => `SELECT id FROM deletions WHERE kind = '${kind}'`;
  return [
    ...deletions.map(
      (d) =>
        `INSERT OR REPLACE INTO deletions (id, tenant_id, kind, at) VALUES (${text(d.id)}, ${text(d.tenant_id)}, ${text(d.kind)}, ${whole(d.at)})`,
    ),
    // A session from back then may since have been ended.
    "DELETE FROM sessions",
    "DELETE FROM identities WHERE provider = 'card'",
    // Only for students who existed back then.
    ...cards.map(
      (c) =>
        `INSERT INTO identities (provider, subject, tenant_id, user_id, created_at) SELECT ${text(c.provider)}, ${text(c.subject)}, tenant_id, id, ${whole(c.created_at)} FROM users WHERE id = ${text(c.user_id)}`,
    ),
    `DELETE FROM assignments WHERE id IN (${deleted("assignment")})`,
    `DELETE FROM users WHERE role = 'student' AND (id IN (${deleted("student")}) OR id IN (SELECT user_id FROM enrollments WHERE class_id IN (${deleted("class")})))`,
    `DELETE FROM classes WHERE id IN (${deleted("class")})`,
    // The same as DELETE_EMPTY_RECORDS in server/db/deleting.ts: a student's record goes with their last seat.
    "DELETE FROM students WHERE NOT EXISTS (SELECT 1 FROM enrollments e WHERE e.student_id = students.id)",
  ];
}

function wrangler(args, show = false) {
  const bin = join(root, "node_modules/wrangler/bin/wrangler.js");
  const run = spawnSync(process.execPath, [bin, "d1", ...args], {
    cwd: root,
    encoding: "utf8",
    stdio: show ? "inherit" : ["inherit", "pipe", "inherit"],
    env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
  });
  if (run.status !== 0) throw new Error(`wrangler d1 ${args[0]} didn't work.\n${run.stdout ?? ""}`);
  return run.stdout;
}

function main([env, when, resume]) {
  if (!/^[a-z]+$/.test(env ?? "") || Number.isNaN(Date.parse(when ?? ""))) {
    console.error("Say which copy and when: node scripts/class-restore.mjs staging 2027-01-15T08:00:00Z");
    return 1;
  }
  const where = ["CLASS_DB", "--env", env, "--remote"];
  // Kept in a file until the end, so a failure halfway loses nothing. Git ignores this folder.
  const folder = join(root, ".wrangler/restore");
  const [copy, sql] = [join(folder, `${env}.json`), join(folder, `${env}.sql`)];
  mkdirSync(folder, { recursive: true });
  if (resume !== "--finish") {
    const read = (query) => JSON.parse(wrangler(["execute", ...where, "--json", "--command", query]))[0].results;
    const kept = { deletions: read(COPY.deletions), cards: read(COPY.cards) };
    // `wx` refuses to replace the copy from a restore that never finished.
    writeFileSync(copy, JSON.stringify(kept), { flag: "wx" });
    console.log(`Copied ${kept.deletions.length} deletions and ${kept.cards.length} cards.`);
    // Asks before doing it.
    wrangler(["time-travel", "restore", "CLASS_DB", "--env", env, "--timestamp", when], true);
  }
  // The copy may be from before a table was added. Does nothing if it's up to date.
  wrangler(["migrations", "apply", "CLASS_DB", "--env", env, "--remote"], true);
  writeFileSync(sql, `${afterRestore(JSON.parse(readFileSync(copy, "utf8"))).join(";\n")};\n`);
  wrangler(["execute", ...where, "--file", sql, "--yes"], true);
  for (const file of [copy, sql]) rmSync(file);
  console.log("Restored. Everyone has to sign in again.");
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (e) {
    console.error(e.message);
    console.error(`
If the database was already restored, finish with the same command and --finish at the end. Until then, students
deleted since that time may be back. If it wasn't restored, delete the files in .wrangler/restore and start again.`);
    process.exitCode = 1;
  }
}
