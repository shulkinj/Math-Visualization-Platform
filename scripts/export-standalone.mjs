#!/usr/bin/env node
// Usage: npm run export -- <visualization-id> [more ids...]
// Writes exports/<id>.html: one file you can post to Google Classroom, Drive, Canvas or email.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const ids = process.argv.slice(2);

if (ids.length === 0) {
  console.error("Usage: npm run export -- <visualization-id>");
  process.exit(1);
}

mkdirSync(join(root, "exports"), { recursive: true });

for (const id of ids) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(id) || !existsSync(join(root, "src/visualizations", id, "index.tsx"))) {
    console.error(`✗ No visualization "${id}" in src/visualizations/`);
    process.exit(1);
  }
  console.log(`→ Exporting ${id}…`);
  execFileSync(
    process.execPath,
    [join(root, "node_modules/vite/bin/vite.js"), "build", "--config", "vite.standalone.config.ts", "--logLevel", "warn"],
    { cwd: root, stdio: "inherit", env: { ...process.env, STANDALONE_ID: id } },
  );
  const buildDir = join(root, "exports", `.build-${id}`);
  const out = join(root, "exports", `${id}.html`);
  renameSync(join(buildDir, "index.html"), out);
  rmSync(buildDir, { recursive: true, force: true });
  console.log(`✓ ${out}`);
}
