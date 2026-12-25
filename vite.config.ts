/// <reference types="vitest/config" />
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { headersFile } from "./server/headers.ts";

/** Tells Cloudflare which security headers to send with the files it serves. Other hosts ignore it. */
const securityHeaders: Plugin = {
  name: "security-headers",
  apply: "build",
  generateBundle() {
    this.emitFile({ type: "asset", fileName: "_headers", source: headersFile() });
  },
};

// Main site build. `base: "./"` gives relative asset paths, so dist/ works at
// any URL path (e.g. GitHub Pages project sites) and even when opened from disk.
export default defineConfig({
  base: "./",
  plugins: [react(), securityHeaders],
  // mathjs (~650 kB) is lazy-loaded with the modules that use it, so the warning is expected.
  build: { chunkSizeWarningLimit: 800 },
  // In development, games use the relay from `npm run relay:local`, and class mode uses `npm run class:dev`.
  // `changeOrigin: false` passes on the real address, which the server compares with where a request came from.
  server: {
    proxy: {
      "/relay": { target: "ws://localhost:8787", ws: true },
      "/api": { target: "http://127.0.0.1:8788", changeOrigin: false },
      "/auth": { target: "http://127.0.0.1:8788", changeOrigin: false },
    },
  },
  test: {
    environment: "node",
    exclude: ["**/node_modules/**", "e2e/**"],
  },
});
