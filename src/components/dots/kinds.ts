import { KIND_IDS } from "../../core/patterns";
import { C } from "../../theme/colors";

export interface KindColor {
  id: string;
  hex: string;
}

/** The colors a group can have. Each one is a kind of group: same color, same kind. */
export const KIND_COLORS: readonly KindColor[] = [C.BLUE, C.GOLD, C.TEAL, C.PINK, C.PURPLE].map((hex, i) => ({
  id: KIND_IDS[i],
  hex,
}));

export const hexOf = (kind: string): string => KIND_COLORS.find((k) => k.id === kind)?.hex ?? C.GREY;

/** Room DotFigure leaves around its dots, as a fraction of the spacing. */
export const FIGURE_PAD = 0.3;
