#!/usr/bin/env node
// Builds dist-demos/: the whole site as one file, and a page that shows it in each design (src/theme/design.ts).
import react from "@vitejs/plugin-react";
import { copyFileSync, renameSync } from "node:fs";
import { build } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

process.env.VITE_DESIGN_DEMOS = "1"; // adds the page for trying practice sets
const outDir = "dist-demos";
await build({ configFile: false, base: "./", plugins: [react(), viteSingleFile()], build: { outDir, emptyOutDir: true, chunkSizeWarningLimit: 1e6 } });
renameSync(`${outDir}/index.html`, `${outDir}/site.html`);
copyFileSync("scripts/design-demos.html", `${outDir}/index.html`);
