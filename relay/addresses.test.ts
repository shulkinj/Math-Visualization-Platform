import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { NetworkInterfaceInfo } from "node:os";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { JoinAddresses } from "../src/multiplayer/protocol";
import { lanAddresses, startNodeRelay } from "./node";

const at = (address: string, internal = false) => ({ address, internal, family: "IPv4" }) as NetworkInterfaceInfo;

describe("where students can join", () => {
  it("puts real networks before VPNs, and leaves out addresses nobody else can use", () => {
    expect(
      lanAddresses({
        lo0: [at("127.0.0.1", true)],
        utun4: [at("100.64.0.9")],
        en5: [at("169.254.3.3")],
        en0: [at("192.168.1.20")],
      }),
    ).toEqual(["192.168.1.20", "100.64.0.9"]);
    expect(lanAddresses({ lo0: [at("127.0.0.1", true)] })).toEqual([]);
  });

  it("tells the lobby, including whether there's a site to open", async () => {
    const dir = mkdtempSync(join(tmpdir(), "relay-"));
    const relay = await startNodeRelay({ port: 0, host: "127.0.0.1", staticDir: dir });
    const ask = async () =>
      (await (await fetch(`http://127.0.0.1:${relay.port}/relay/addresses`)).json()) as JoinAddresses;
    try {
      expect(await ask()).toEqual({ origins: relay.origins, built: false });
      writeFileSync(join(dir, "index.html"), "<p>hi");
      expect((await ask()).built).toBe(true);
      for (const o of relay.origins) expect(o).toMatch(new RegExp(`^http://[\\d.]+:${relay.port}$`));
    } finally {
      await relay.close();
      rmSync(dir, { recursive: true });
    }
  });
});
