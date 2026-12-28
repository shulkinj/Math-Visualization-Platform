#!/usr/bin/env node
// Checks which folders may import from which, so visualizations and games stay swappable and the
// standalone exports stay free of multiplayer code. Runs as part of `npm test`.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SHARED = ["core", "components", "theme"];

/** The 3D engine: plain math in one folder, and three.js in another that nobody loads until they need it. */
const ENGINE = "src/core/engine3d/";
const THREE = "src/components/stage3d/three/";

/** The module kind a repo path belongs to: { layer: "games", id: "slope-snipers" }. */
export function layerOf(path) {
  const parts = path.split(sep).join("/").split("/");
  if (parts[0] === "relay" || parts[0] === "server") return { layer: parts[0] };
  if (parts[0] !== "src" || parts.length < 3) return { layer: "app" };
  const layer = parts[1];
  return layer === "visualizations" || layer === "games" ? { layer, id: parts[2] } : { layer };
}

/** The programs that run class mode's server. They may use what `server/index.ts` exports, and nothing deeper. */
const SHELLS = ["relay/worker.ts"];
const slashes = (path) => path.split(sep).join("/");
const isTest = (path) => /\.test\.tsx?$/.test(path) || slashes(path).startsWith("server/testing/");

/** Why `from` may not import `to` (repo-relative paths), or null if it may. */
export function problemWith(from, to) {
  const a = layerOf(from);
  const b = layerOf(to);
  if (b.layer === "server" && a.layer !== "server") {
    if (!SHELLS.includes(slashes(from))) return "only the server's shells may import server/";
    if (!["server", "server/index", "server/index.ts"].includes(slashes(to)))
      return "shells may import only server/index.ts";
  }
  if (b.layer === "classroom" && !["app", "classroom"].includes(a.layer))
    return "guest pages, games and servers may not depend on class mode";
  if (a.layer === "classroom" && ![...SHARED, "classroom"].includes(b.layer))
    return "class mode's pages may import only core/, components/ and theme/";
  if (a.layer === "server" && !["core", "server"].includes(b.layer)) {
    const practice = /^src\/visualizations\/[^/]+\/practice(\.ts)?$/.test(slashes(to));
    // Its tests also use each activity's sample answers.
    const examples = isTest(from) && /^src\/visualizations\/[^/]+\/practice\.examples(\.ts)?$/.test(slashes(to));
    if (!practice && !examples) return "server/ may import only core/ and visualizations/*/practice.ts";
  }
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

/** Why `from` may not import `to` because of the 3D engine. `loads` is false for types and for dynamic import(). */
export function engineProblem(from, to, loads = true) {
  const [a, b] = [slashes(from), slashes(to)];
  if (a.startsWith(ENGINE) && !b.startsWith(ENGINE) && !/^src\/core\/(easing|math\/)/.test(b))
    return "core/engine3d/ may use only itself, core/easing and core/math/";
  if (loads && b.startsWith(THREE) && !a.startsWith(THREE))
    return "load components/stage3d/three/ with a dynamic import(), so pages without 3D don't download three.js";
  return null;
}

/** Why `from` may not use this package, or null if it may. The server must run anywhere, so nothing tied to one place. */
export function packageProblem(from, spec) {
  const file = slashes(from);
  if (file.startsWith(ENGINE) && !isTest(file)) return "core/engine3d/ is plain TypeScript, with no packages";
  if (/^(three|@react-three)(\/|$)/.test(spec) && !file.startsWith(THREE))
    return "only components/stage3d/three/ may use three.js";
  if (layerOf(from).layer !== "server" || isTest(from)) return null;
  return /^(node|cloudflare):/.test(spec) ? "server/ must run on both Cloudflare and Node" : null;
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

/** The modules that come along when this one loads: everything except types and dynamic import(). */
export function loadedBy(code) {
  const later = /\bimport\s*\(\s*["'`][^"'`]+["'`]/g;
  const types = /\b(?:import|export)\s+type\b[^;"'`]*?\bfrom\s*["'][^"']+["']/g;
  return importsIn(code.replace(later, "").replace(types, ""));
}

/** The file an import means, or null if there isn't one. */
function resolveFile(root, from, spec) {
  const base = resolve(root, dirname(from), spec);
  const found = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"]
    .map((end) => base + end)
    .find((f) => {
      const stat = statSync(f, { throwIfNoEntry: false });
      return stat?.isFile();
    });
  return found ? slashes(relative(root, found)) : null;
}

/**
 * The server runs practice files, so nothing they reach may need a page: no components, styles or packages.
 * Follows every import, because the trouble is usually two files away.
 */
export function practiceProblems(root, start) {
  const problems = [];
  const seen = new Set([start]);
  const queue = [start];
  for (const file of queue) {
    for (const spec of importsIn(readFileSync(join(root, file), "utf8"))) {
      const to = spec.startsWith(".") ? resolveFile(root, file, spec) : null;
      const pure = to?.endsWith(".ts") && [layerOf(start).layer, "core"].includes(layerOf(to).layer);
      if (!pure) problems.push(`${start} reaches "${spec}" through ${file}: practice files may use only plain code`);
      else if (!seen.has(to)) {
        seen.add(to);
        queue.push(to);
      }
    }
  }
  return problems;
}

export function checkBoundaries(root) {
  const problems = [];
  const visualizations = join(root, "src/visualizations");
  for (const id of readdirSync(visualizations)) {
    const file = `src/visualizations/${id}/practice.ts`;
    if (existsSync(join(root, file))) problems.push(...practiceProblems(root, file));
  }
  for (const dir of ["src", "relay", "server"]) {
    for (const entry of readdirSync(join(root, dir), { recursive: true, withFileTypes: true })) {
      if (!entry.isFile() || !/\.(tsx?|mjs|css)$/.test(entry.name)) continue;
      const file = join(entry.parentPath, entry.name);
      const from = relative(root, file);
      const code = readFileSync(file, "utf8");
      const loaded = new Set(loadedBy(code));
      for (const spec of importsIn(code)) {
        if (!spec.startsWith(".")) {
          const why = packageProblem(from, spec);
          if (why) problems.push(`${from} imports "${spec}": ${why}`);
          continue;
        }
        const to = relative(root, resolve(dirname(file), spec));
        const why = problemWith(from, to) ?? engineProblem(from, to, loaded.has(spec));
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
