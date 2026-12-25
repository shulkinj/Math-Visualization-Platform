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

/** Addresses students can type. On the school-network server, "localhost" only works on the teacher's computer. */
export function joinBases(origins: string[]): string[] {
  const here = location.origin + location.pathname;
  if (isLocal) return [`${here}?${LOCAL}`];
  const onLocalhost = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  return onLocalhost && origins.length ? origins.map((o) => `${o}/`) : [here];
}

export const joinUrl = (base: string, code: string) => `${base}#/play/${code}`;

/** What went wrong, in words for the person looking at it. */
export const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));
