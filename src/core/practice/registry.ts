import type { AnyPractice } from "./types";

/*
 * Finds every activity's practice.ts by itself, like core/registry does for activities. Only pages that
 * show practice sets load this. The Worker's bundle has no import.meta.glob, so the server uses server/practiceList.ts instead.
 */
const files = import.meta.glob<AnyPractice>(["../../visualizations/*/practice.ts", "!../../visualizations/_*/**"], {
  import: "default",
});
const loaders = new Map(Object.entries(files).map(([path, load]) => [path.split("/").at(-2)!, load]));

/** An activity without practice is still an activity: it just can't be given as a checked set. */
export const hasPractice = (id: string) => loaders.has(id);

const cache = new Map<string, Promise<AnyPractice>>();

/** The same promise is returned each time, so it works with React's `use()`. */
export function loadPractice(id: string): Promise<AnyPractice> {
  let p = cache.get(id);
  if (!p) {
    const load = loaders.get(id);
    p = load ? load() : Promise.reject(new Error(`"${id}" has no practice sets`));
    cache.set(id, p);
  }
  return p;
}
