/** `npm run relay:local`: the school-network game server. */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { startNodeRelay } from "./node";

export async function main(root: string) {
  const staticDir = join(root, "dist");
  const relay = await startNodeRelay({ port: Number(process.env.PORT ?? 8787), staticDir });
  console.log(`
Game server is running.

  You (teacher):  http://localhost:${relay.port}/#/host
  Students:       ${relay.origins.map((o) => `${o}/#/play`).join("\n                  ") || "(no network found)"}

Keep this window open while you play. Press Ctrl+C to stop.`);
  if (!existsSync(join(staticDir, "index.html")))
    console.log("\nThe site isn't built yet. Run this first: npm run build");
}
