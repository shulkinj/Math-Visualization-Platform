import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

/**
 * Builds ONE visualization into ONE self-contained HTML file (JS, CSS and
 * fonts all inlined). Run it through `npm run export -- <id>`, not directly.
 */
const id = process.env.STANDALONE_ID;
if (!id || !/^[a-z0-9][a-z0-9-]*$/.test(id)) {
  throw new Error("Set STANDALONE_ID to a visualization id, e.g. STANDALONE_ID=linear-transformation");
}

/** Narrow the registry's globs from "*" to this one id, so other modules aren't bundled. */
function onlyThisVisualization(vizId: string): Plugin {
  return {
    name: "only-this-visualization",
    enforce: "pre",
    transform(code, file) {
      if (!file.replace(/\\/g, "/").endsWith("src/core/registry.ts")) return;
      return code.replaceAll("../visualizations/*/", `../visualizations/${vizId}/`);
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [onlyThisVisualization(id), react(), viteSingleFile()],
  define: {
    "import.meta.env.VITE_STANDALONE_ID": JSON.stringify(id),
  },
  build: {
    outDir: `exports/.build-${id}`,
    emptyOutDir: true,
  },
});
