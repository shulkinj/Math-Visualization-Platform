/**
 * The roster file: which student sits in which seat. It's a CSV file, so it opens in Excel or Google Sheets, and it
 * stays on the teacher's computer. Nothing in this folder may send anything.
 */
import { csvText, parseCsv } from "../sheets/csv";

/** Names by class id, then by seat number. */
export type Names = Readonly<Record<string, Readonly<Record<number, string>>>>;
export interface ClassLabel {
  id: string;
  label: string;
}
const HEADER = ["Class", "Seat", "Name", "Class id (don't change)"];
const LONGEST = 80;

export const cleanName = (name: string) => name.replace(/\s+/g, " ").trim().slice(0, LONGEST);

/** Without empty names or empty classes. */
export function tidy(names: Names): Names {
  const out: Record<string, Record<number, string>> = {};
  for (const [id, seats] of Object.entries(names)) {
    const kept = Object.entries(seats).filter(([, name]) => name);
    if (kept.length) out[id] = Object.fromEntries(kept);
  }
  return out;
}

export function rosterText(names: Names, classes: readonly ClassLabel[]): string {
  const rows = Object.entries(tidy(names)).flatMap(([id, seats]) => {
    const label = classes.find((c) => c.id === id)?.label ?? "Deleted class";
    return Object.entries(seats)
      .map(([seat, name]) => [label, Number(seat), name, id] as const)
      .sort((a, b) => a[1] - b[1]);
  });
  return csvText([HEADER, ...rows]);
}

/** Reads a roster file, perhaps edited in a spreadsheet. Null if it isn't one. */
export function readRoster(text: string, classes: readonly ClassLabel[]): Names | null {
  const [header, ...rows] = parseCsv(text);
  const column = (name: string) => header?.findIndex((h) => h.trim().toLowerCase().startsWith(name)) ?? -1;
  // "class id" starts with "class" too, but comes later.
  const [label, seat, name, id] = [column("class"), column("seat"), column("name"), column("class id")];
  if (label < 0 || seat < 0 || name < 0) return null;
  const names: Record<string, Record<number, string>> = {};
  for (const row of rows) {
    const known =
      classes.find((c) => c.id === row[id]?.trim()) ??
      classes.find((c) => c.label.toLowerCase() === row[label]?.trim().toLowerCase());
    const classId = known?.id ?? row[id]?.trim();
    const number = Number(row[seat]);
    if (!classId || !Number.isInteger(number) || number < 1) continue;
    (names[classId] ??= {})[number] = cleanName(row[name] ?? "");
  }
  return tidy(names);
}

export const sameNames = (a: Names, b: Names) => differences(a, b) === 0;

/** How many seats have a different name. */
export function differences(a: Names, b: Names): number {
  let n = 0;
  for (const id of new Set([...Object.keys(a), ...Object.keys(b)]))
    for (const seat of new Set([...Object.keys(a[id] ?? {}), ...Object.keys(b[id] ?? {})]))
      if ((a[id]?.[Number(seat)] ?? "") !== (b[id]?.[Number(seat)] ?? "")) n++;
  return n;
}

/** The names in a pasted list, one on each line. */
export const pastedNames = (text: string) => text.split(/\r?\n/).map(cleanName).filter(Boolean);
