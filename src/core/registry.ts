import { byTeachingOrder } from "./topics";
import type { AnyVisualization, ThumbnailDef, VisualizationMeta } from "./types";

/*
 * Auto-discovery. Every folder in src/visualizations/ that has meta.ts and
 * index.tsx is registered; folders starting with "_" (like _template) are skipped.
 *
 * meta.ts is loaded eagerly so the gallery can list everything. index.tsx is
 * loaded lazily, so heavy modules (e.g. 3D) only download when opened.
 * thumbnail.tsx is eager too, so it must stay small (src/app/gallery.test.tsx checks).
 *
 * The standalone export build rewrites the "*" in these globs to a single id
 * (see vite.standalone.config.ts), so an exported file contains one module.
 */
const metaFiles = import.meta.glob<VisualizationMeta>(["../visualizations/*/meta.ts", "!../visualizations/_*/**"], {
  eager: true,
  import: "default",
});
const thumbnailFiles = import.meta.glob<ThumbnailDef>(
  ["../visualizations/*/thumbnail.tsx", "!../visualizations/_*/**"],
  { eager: true, import: "default" },
);
const moduleLoaders = import.meta.glob<AnyVisualization>(
  ["../visualizations/*/index.tsx", "!../visualizations/_*/**"],
  { import: "default" },
);

const folderOf = (path: string) => path.split("/").at(-2)!;

const metas = new Map<string, VisualizationMeta>();
for (const [path, meta] of Object.entries(metaFiles)) {
  const folder = folderOf(path);
  if (meta.id !== folder) {
    console.warn(`[registry] meta.id "${meta.id}" does not match folder "${folder}". Using folder name.`);
  }
  metas.set(folder, { ...meta, id: folder });
}

const thumbnails = new Map(Object.entries(thumbnailFiles).map(([path, t]) => [folderOf(path), t]));

const loaders = new Map<string, () => Promise<AnyVisualization>>();
for (const [path, load] of Object.entries(moduleLoaders)) loaders.set(folderOf(path), load);

/** Every activity, in teaching order (core/topics.ts). */
export function listVisualizations(): VisualizationMeta[] {
  return [...metas.values()]
    .filter((m) => loaders.has(m.id))
    .sort(byTeachingOrder);
}

export function getMeta(id: string): VisualizationMeta | undefined {
  return metas.get(id);
}

export function getThumbnail(id: string): ThumbnailDef | undefined {
  return thumbnails.get(id);
}

const cache = new Map<string, Promise<AnyVisualization>>();

/** Load a module by id. The same promise is returned each time, so it works with React's `use()`. */
export function loadVisualization(id: string): Promise<AnyVisualization> {
  let p = cache.get(id);
  if (!p) {
    const load = loaders.get(id);
    p = load ? load() : Promise.reject(new Error(`Unknown visualization "${id}"`));
    cache.set(id, p);
  }
  return p;
}
