import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from "lz-string";

/**
 * What a share link carries in its `?s=` query param.
 * A link with `s` opens in student mode.
 */
export interface SharePayload {
  v: 1;
  /** Param values that differ from the defaults. */
  p?: Record<string, unknown>;
  /** Params students can't change. "*" locks all of them. */
  lock?: string[];
  /** Hide the controls panel entirely. */
  hide?: boolean;
  /** Hash of an unlock code (see hashUnlockCode). */
  code?: string;
  /** Title or prompt shown to students above the visualization. */
  t?: string;
}

export function encodeShare(payload: SharePayload): string {
  return compressToEncodedURIComponent(JSON.stringify(payload));
}

export function decodeShare(s: string | null): SharePayload | null {
  if (!s) return null;
  try {
    const json = decompressFromEncodedURIComponent(s);
    if (!json) return null;
    const data = JSON.parse(json) as unknown;
    if (!data || typeof data !== "object" || (data as { v?: unknown }).v !== 1) return null;
    const d = data as Record<string, unknown>;
    return {
      v: 1,
      p: d.p && typeof d.p === "object" ? (d.p as Record<string, unknown>) : undefined,
      lock: Array.isArray(d.lock) ? d.lock.filter((x): x is string => typeof x === "string") : undefined,
      hide: d.hide === true ? true : undefined,
      code: typeof d.code === "string" ? d.code : undefined,
      t: typeof d.t === "string" ? d.t.slice(0, 500) : undefined,
    };
  } catch {
    return null;
  }
}

/** Build a full link to a visualization. Uses hash routing, so it works on any static host and from file://. */
export function buildShareUrl(id: string, payload: SharePayload, base = currentBase()): string {
  return `${base}#/v/${encodeURIComponent(id)}?s=${encodeShare(payload)}`;
}

function currentBase(): string {
  const { origin, pathname } = window.location;
  return origin === "null" || origin.startsWith("file:") ? window.location.href.split("#")[0] : origin + pathname;
}

/**
 * Hash an unlock code. NOT SECURITY: the site is static, so anyone who reads
 * the source can get past this gate. It only keeps casual visitors out.
 * Uses cyrb53, a fast synchronous hash that works without crypto.subtle (e.g. on file://).
 */
export function hashUnlockCode(code: string, salt: string): string {
  const str = `${salt}:${code.trim().toLowerCase()}`;
  let h1 = 0xdeadbeef ^ 0x9e3779b9;
  let h2 = 0x41c6ce57 ^ 0x9e3779b9;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

export function isLocked(payload: SharePayload | null, key: string): boolean {
  if (!payload?.lock) return false;
  return payload.lock.includes("*") || payload.lock.includes(key);
}
