/**
 * Manim Community colour palette, the colours used in 3Blue1Brown videos.
 * Each hue has shades A (lightest) to E (darkest); the bare name is shade C.
 */
export const MANIM = {
  BLUE_A: "#C7E9F1", BLUE_B: "#9CDCEB", BLUE_C: "#58C4DD", BLUE_D: "#29ABCA", BLUE_E: "#236B8E",
  TEAL_A: "#ACEAD7", TEAL_B: "#76DDC0", TEAL_C: "#5CD0B3", TEAL_D: "#55C1A7", TEAL_E: "#49A88F",
  GREEN_A: "#C9E2AE", GREEN_B: "#A6CF8C", GREEN_C: "#83C167", GREEN_D: "#77B05D", GREEN_E: "#699C52",
  YELLOW_A: "#FFF1B6", YELLOW_B: "#FFEA94", YELLOW_C: "#FFFF00", YELLOW_D: "#F4D345", YELLOW_E: "#E8C11C",
  GOLD_A: "#F7C797", GOLD_B: "#F9B775", GOLD_C: "#F0AC5F", GOLD_D: "#E1A158", GOLD_E: "#C78D46",
  RED_A: "#F7A1A3", RED_B: "#FF8080", RED_C: "#FC6255", RED_D: "#E65A4C", RED_E: "#CF5044",
  MAROON_A: "#ECABC1", MAROON_B: "#EC92AB", MAROON_C: "#C55F73", MAROON_D: "#A24D61", MAROON_E: "#94424F",
  PURPLE_A: "#CAA3E8", PURPLE_B: "#B189C6", PURPLE_C: "#9A72AC", PURPLE_D: "#715582", PURPLE_E: "#644172",
  GREY_A: "#DDDDDD", GREY_B: "#BBBBBB", GREY_C: "#888888", GREY_D: "#444444", GREY_E: "#222222",
  WHITE: "#FFFFFF",
  BLACK: "#000000",
  PINK: "#D147BD",
  ORANGE: "#FF862F",
} as const;

/** Short names for the colours you reach for most often. */
export const C = {
  BLUE: MANIM.BLUE_C,
  TEAL: MANIM.TEAL_C,
  GREEN: MANIM.GREEN_C,
  YELLOW: MANIM.YELLOW_C,
  GOLD: MANIM.GOLD_C,
  RED: MANIM.RED_C,
  MAROON: MANIM.MAROON_C,
  PURPLE: MANIM.PURPLE_C,
  PINK: MANIM.PINK,
  ORANGE: MANIM.ORANGE,
  GREY: MANIM.GREY_C,
  WHITE: MANIM.WHITE,
  BG: MANIM.BLACK,
} as const;

export type PaletteColor = keyof typeof C;

/** 3b1b conventions. */
export const ROLE = {
  iHat: C.GREEN,
  jHat: C.RED,
  vector: C.YELLOW,
  grid: MANIM.BLUE_D,
  axis: C.WHITE,
  graph: C.BLUE,
  derivative: C.GREEN,
  highlight: C.YELLOW,
} as const;
