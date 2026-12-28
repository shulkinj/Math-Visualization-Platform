import type { RendererChoice } from "../../components/stage3d";
import type { Tier } from "../../core/engine3d";

/** What every stage in the lab is given. */
export interface Settings {
  quality: Tier | "auto";
  renderer: RendererChoice;
  calm: boolean;
}
