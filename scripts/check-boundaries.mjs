#!/usr/bin/env node
// Checks which folders may import from which, so visualizations and games stay swappable and the
// standalone exports stay free of multiplayer code. Runs as part of `npm test`.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SHARED = ["core", "components", "theme"];

/** The module kind a repo path belongs to: { layer: "games", id: "slope-snipers" }. */
export function layerOf(path) {
  const parts = path.split(sep).join("/").split("/");
  if (parts[0] === "relay") return { layer: "relay" };
  if (parts[0] !== "src" || parts.length < 3) return { layer: "app" };
  const layer = parts[1];
  return layer === "visualizations" || layer === "games" ? { layer, id: parts[2] } : { layer };
}

/** Why `from` may not import `to` (repo-relative paths), or null if it may. */
export function problemWith(from, to) {
  const a = layerOf(from);
  const b = layerOf(to);
  if (SHARED.includes(a.layer) && ["games", "visualizations", "multiplayer", "relay"].includes(b.layer))
    return `shared code may not depend on ${b.layer}/`;
  if (a.layer === "visualizations") {
    if (b.layer === "visualizations") return a.id === b.id ? null : "visualizations may not import each other";
    if (!SHARED.includes(b.layer)) return "visualizations may import only core/, components/ and theme/";
  }
  if (a.layer === "games") {
    if (b.layer === "games") return a.id === b.id ? null : "games may not import each other";
    if (![...SHARED, "multiplayer"].includes(b.layer))
      return "games may import only core/, components/, theme/ and multiplayer/";
  }
  if (["multiplayer", "relay"].includes(a.layer) && ["games", "visualizations"].includes(b.layer))
    return "the multiplayer platform finds games through its registry, never by importing them";
  return null;
}

/** Every module named in an import, export-from, dynamic import() or CSS @import. */
export function importsIn(code) {
  const text = code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1");
  const patterns = [
    /\b(?:import|export)\b[^;"'`]*?\bfrom\s*["']([^"']+)["']/g,
    /\bimport\s*["']([^"']+)["']/g,
    /\bimport\s*\(\s*["'`]([^"'`]+)["'`]/g,
    /@import\s+(?:url\()?["']?([^"')\s;]+)/g,
  ];
  return patterns.flatMap((re) => [...text.matchAll(re)].map((m) => m[1]));
}

export function checkBoundaries(root) {
  const problems = [];
  for (const dir of ["src", "relay"]) {
    for (const entry of readdirSync(join(root, dir), { recursive: true, withFileTypes: true })) {
      if (!entry.isFile() || !/\.(tsx?|mjs|css)$/.test(entry.name)) continue;
      const file = join(entry.parentPath, entry.name);
      const from = relative(root, file);
      for (const spec of importsIn(readFileSync(file, "utf8"))) {
        if (!spec.startsWith(".")) continue;
        const to = relative(root, resolve(dirname(file), spec));
        const why = problemWith(from, to);
        if (why) problems.push(`${from} imports "${spec}": ${why}`);
      }
    }
  }
  return problems;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const problems = checkBoundaries(join(dirname(fileURLToPath(import.meta.url)), ".."));
  if (problems.length) {
    console.error(`✗ Folder boundaries broken:\n${problems.map((p) => `  ${p}`).join("\n")}`);
    process.exit(1);
  }
  console.log("✓ Folder boundaries");
}
