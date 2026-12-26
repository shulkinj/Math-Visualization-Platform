import type { ParamSchema, ThumbnailDef, VisualizationMeta, VisualizationModule } from "./types";

/**
 * Declare a visualization module. Use it as the default export of
 * src/visualizations/<id>/index.tsx. The `const` type parameter keeps
 * literal types (e.g. select options) so `params` is fully typed.
 */
export function defineVisualization<const S extends ParamSchema>(
  module: VisualizationModule<S>,
): VisualizationModule<S> {
  return module;
}

/** Declare a module's metadata. Use it as the default export of src/visualizations/<id>/meta.ts. */
export function defineMeta(meta: VisualizationMeta): VisualizationMeta {
  return meta;
}

/** Declare a home page thumbnail. Use it as the default export of src/visualizations/<id>/thumbnail.tsx. */
export function defineThumbnail(thumbnail: ThumbnailDef): ThumbnailDef {
  return thumbnail;
}
