import type { Material, TileKind } from "../../core/engine3d";
import { C, MANIM, ROLE } from "../../theme/colors";

/** The usual night sky behind a scene, and the darker color between panels. */
export const NAVY = "#0B1230";
export const GAP = "#04060F";

/** Starting points in the project's colors. A game can use its own. */
export const SOLID: Required<Pick<Material, "color" | "edge" | "edgeStrength">> = {
  color: MANIM.BLUE_D,
  edge: MANIM.BLUE_A,
  edgeStrength: 0.9,
};
export const BEACON_COLOR: string = ROLE.highlight;
export const LABEL_COLOR: string = C.WHITE;
export const TILE = {
  color: "#26366B",
  edge: MANIM.BLUE_D,
  edgeStrength: 0.35,
  height: 0.25,
  width: 0.94,
} satisfies TileKind;

export const FLOORS = {
  plain: TILE,
  fragile: {
    ...TILE,
    color: "#6B4A2B",
    edge: C.ORANGE,
    edgeStrength: 0.8,
    height: 0.12,
    mark: "cracks",
    markColor: C.ORANGE,
    label: "fragile",
  },
  goal: { ...TILE, color: "#2C4A2E", edge: C.GREEN, edgeStrength: 1, label: "goal" },
} satisfies Record<string, TileKind>;
