/**
 * For games with big views, such as a whole map: send only what changed since the last message. A view is compared one
 * field at a time. A long string that keeps its length, like a packed map, is sent as the few places that differ.
 */
export interface ViewPatch {
  /** Fields that are new or different. */
  set?: Record<string, unknown>;
  /** Fields that are gone. */
  drop?: string[];
  /** Strings with some parts replaced. */
  edit?: Record<string, [at: number, text: string][]>;
}

type View = Record<string, unknown>;

/** Shorter strings aren't worth picking apart. */
const LONG = 64;
/** Changes closer than this go together, because starting a new one costs about as much. */
const GAP = 8;

function editsBetween(a: string, b: string): [number, string][] {
  const out: [number, string][] = [];
  for (let i = 0; i < b.length; i++) {
    if (a[i] === b[i]) continue;
    let end = i + 1;
    for (let j = end; j < b.length && j - end < GAP; j++) if (a[j] !== b[j]) end = j + 1;
    out.push([i, b.slice(i, end)]);
    i = end;
  }
  return out;
}

export function diffView(before: View, after: View): ViewPatch {
  const patch: ViewPatch = {};
  for (const [key, value] of Object.entries(after)) {
    const old = before[key];
    const text = JSON.stringify(value);
    if (text === undefined || JSON.stringify(old) === text) continue;
    if (typeof value === "string" && typeof old === "string" && value.length === old.length && value.length >= LONG) {
      const edits = editsBetween(old, value);
      if (JSON.stringify(edits).length < text.length) {
        (patch.edit ??= {})[key] = edits;
        continue;
      }
    }
    (patch.set ??= {})[key] = value;
  }
  const gone = Object.keys(before).filter((key) => after[key] === undefined && before[key] !== undefined);
  if (gone.length) patch.drop = gone;
  return patch;
}

export function applyPatch(before: View, { set, drop, edit }: ViewPatch): View {
  const out: View = { ...before, ...set };
  for (const key of drop ?? []) delete out[key];
  for (const [key, edits] of Object.entries(edit ?? {})) {
    let text = before[key] as string;
    for (const [at, part] of edits) text = text.slice(0, at) + part + text.slice(at + part.length);
    out[key] = text;
  }
  return out;
}
