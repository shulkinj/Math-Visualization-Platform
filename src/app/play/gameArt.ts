import type { ThumbnailDef } from "../../core/types";

/** Each game's small moving picture, for its card on the Play page. */
const files = import.meta.glob<ThumbnailDef>(["../../games/*/thumbnail.tsx", "!../../games/_*/**"], {
  eager: true,
  import: "default",
});
const pictures = new Map(Object.entries(files).map(([path, t]) => [path.split("/").at(-2)!, t]));

export const getGameThumbnail = (id: string) => pictures.get(id);
