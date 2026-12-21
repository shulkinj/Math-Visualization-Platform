import type { ParamSchema } from "./types";

/**
 * Student links a teacher has saved for one activity, so different students
 * or groups can get different examples of the same activity. Kept in this
 * browser's localStorage; nothing is sent anywhere.
 */
export interface SavedLink {
  id: string;
  /** Who it's for, e.g. "Table 3" or "Sam". Only the teacher sees this. */
  label: string;
  url: string;
  /** The settings that differ from the defaults, in words. */
  summary: string;
  savedAt: number;
}

const keyFor = (activityId: string) => `mvp.savedLinks.${activityId}`;

export function loadSavedLinks(activityId: string): SavedLink[] {
  try {
    const raw = localStorage.getItem(keyFor(activityId));
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(list) ? (list as SavedLink[]) : [];
  } catch {
    return []; // storage blocked or corrupted: start empty
  }
}

export function storeSavedLinks(activityId: string, links: SavedLink[]): void {
  try {
    if (links.length) localStorage.setItem(keyFor(activityId), JSON.stringify(links));
    else localStorage.removeItem(keyFor(activityId));
  } catch {
    // Storage can be blocked (private windows, some school policies). The links still work this session.
  }
}

/** "x² tiles: 2 · Your own examples: x^2+6x+9; …", from the settings that differ from the defaults. */
export function describeSettings(schema: ParamSchema, changed: Record<string, unknown>, lockNote?: string): string {
  const parts = Object.entries(changed).map(([k, v]) => {
    const def = schema[k];
    const label = def?.label ?? k;
    let shown: string;
    if (def?.type === "select" && def.optionLabels && typeof v === "string") shown = def.optionLabels[v] ?? v;
    else if (typeof v === "boolean") shown = v ? "on" : "off";
    else if (Array.isArray(v)) shown = `(${v.join(", ")})`;
    else shown = String(v);
    return `${label}: ${shown}`;
  });
  if (lockNote) parts.push(lockNote);
  return parts.join(" · ") || "Default settings";
}

/** All the links as "label: url" lines, for pasting into a class page or spreadsheet. */
export const linksAsText = (links: SavedLink[]) => links.map((l) => `${l.label}: ${l.url}`).join("\n");
