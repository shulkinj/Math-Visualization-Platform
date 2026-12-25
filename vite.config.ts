/// <reference types="vitest/config" />
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Main site build. `base: "./"` gives relative asset paths, so dist/ works at
// any URL path (e.g. GitHub Pages project sites) and even when opened from disk.
export default defineConfig({
  base: "./",
  plugins: [react()],
  // mathjs (~650 kB) is lazy-loaded with the modules that use it, so the warning is expected.
  build: { chunkSizeWarningLimit: 800 },
  // In development, games use the relay from `npm run relay:local`.
  server: { proxy: { "/relay": { target: "ws://localhost:8787", ws: true } } },
  test: {
    environment: "node",
  },
});
