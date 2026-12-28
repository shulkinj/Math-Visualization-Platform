import { C, MANIM } from "../../theme/colors";
import { LOOKS } from "./looks";

/** Neighbors in this list are far apart in hue. Fifteen, so with eight shapes the first 120 seats all differ. */
const COLORS = [
  C.BLUE,
  C.ORANGE,
  C.GREEN,
  MANIM.PURPLE_A,
  MANIM.YELLOW_D,
  C.RED,
  MANIM.TEAL_B,
  MANIM.PINK,
  MANIM.GOLD_B,
  MANIM.BLUE_A,
  MANIM.MAROON_B,
  MANIM.GREEN_A,
  C.PURPLE,
  MANIM.TEAL_E,
  MANIM.RED_A,
];
/** For games where a team shares a color and each player has a shape, so that color never stands alone. */
export const colorOf = (group: number) => COLORS[group % COLORS.length];
export const shapeOf = (seat: number) => LOOKS[seat % LOOKS.length];
