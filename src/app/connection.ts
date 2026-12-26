import type { JoinAddresses } from "../multiplayer/protocol";
import { sameBrowserWire, sameOriginRelay, webSocketWire, type OpenWire } from "../multiplayer/transport";

/*
 * `?transport=local` plays between tabs of this browser with no server. It also works after the "#",
 * and is moved in front of it so it survives moving between pages.
 */
const LOCAL = "transport=local";
if (location.hash.includes(LOCAL) && !location.search.includes(LOCAL)) {
  const hash = location.hash.replace(new RegExp(`[?&]${LOCAL}`), "");
  history.replaceState(null, "", `${location.pathname}?${LOCAL}${hash}`);
}
export const isLocal = new URLSearchParams(location.search).get("transport") === "local";

export const openWire: OpenWire = isLocal ? sameBrowserWire(localStorage) : webSocketWire(sameOriginRelay());

/** Where students can join, or why they can't yet. */
export type JoinPlaces = { bases: string[]; onlyHere?: boolean } | { problem: "server" | "network" | "not-built" };

/** "localhost" only works on the teacher's own computer. */
const onLocalhost = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);

/**
 * The page's own address, or null if the school-network server has to be asked for one. `knowsAddresses` is false for
 * the Cloudflare server, even when it's being tried out on this computer.
 */
export function ownPlace(knowsAddresses: boolean): JoinPlaces | null {
  const here = location.origin + location.pathname;
  if (isLocal) return { bases: [`${here}?${LOCAL}`], onlyHere: true };
  if (!onLocalhost) return { bases: [here] };
  return knowsAddresses ? null : { bases: [here], onlyHere: true };
}

export function placesFrom({ origins, built }: JoinAddresses): JoinPlaces {
  if (!built) return { problem: "not-built" };
  return origins.length ? { bases: origins.map((o) => `${o}/`) } : { problem: "network" };
}

/** Ask the school-network server which addresses work right now. */
export async function askForPlaces(): Promise<JoinPlaces> {
  try {
    const reply = await fetch("/relay/addresses", { cache: "no-store", signal: AbortSignal.timeout(4000) });
    if (!reply.ok) return { problem: "server" };
    return placesFrom((await reply.json()) as JoinAddresses);
  } catch {
    return { problem: "server" };
  }
}

export const joinUrl = (base: string, code: string) => `${base}#/play/${code}`;

/** What went wrong, in words for the person looking at it. */
export const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));
