import { DESIGN, type Design } from "./design";

/**
 * Manim Community colour palette, the colours used in 3Blue1Brown videos.
 * Each hue has shades A (lightest) to E (darkest); the bare name is shade C.
 */
const MANIM_COLORS = {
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

/** The design demos' palette. Rose isn't in the original eight: wrong answers need a color of their own. */
const NIGHT = {
  bg: DESIGN === "moonrise" ? "#12101E" : "#161524", card: "#211F36", star: "#EAE6F5",
  cyan: "#7BDFF2", peach: "#FFAE96", mint: "#86DF9C", lilac: "#C8A2F8", butter: "#FCE38A", rose: "#FF6480",
};

function mix(a: string, b: string, amount: number): string {
  const at = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
  return `#${[1, 3, 5].map((i) => Math.round(at(a, i) + (at(b, i) - at(a, i)) * amount).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

/** A hue's five shades, A (lightest) to E (darkest), all tinted toward the night. */
const shades = <N extends string>(name: N, hex: string) =>
  ({
    [`${name}_A`]: mix(hex, NIGHT.star, 0.55),
    [`${name}_B`]: mix(hex, NIGHT.star, 0.28),
    [`${name}_C`]: hex,
    [`${name}_D`]: mix(hex, NIGHT.bg, 0.38),
    [`${name}_E`]: mix(hex, NIGHT.bg, 0.66),
  }) as Record<`${N}_${"A" | "B" | "C" | "D" | "E"}`, string>;

/**
 * Hues keep their family in every design, because activities name them ("count the green pieces").
 * What changes between designs is which color leads, and the ROLEs below.
 */
export const MANIM: Record<keyof typeof MANIM_COLORS, string> = !DESIGN
  ? MANIM_COLORS
  : {
      ...shades("BLUE", NIGHT.cyan),
      ...shades("TEAL", "#5FC7C0"),
      ...shades("GREEN", NIGHT.mint),
      ...shades("YELLOW", NIGHT.butter),
      ...shades("GOLD", NIGHT.peach),
      ...shades("RED", NIGHT.rose),
      ...shades("MAROON", "#D77FA8"),
      ...shades("PURPLE", NIGHT.lilac),
      GREY_A: "#D3CEE4", GREY_B: "#B3AECB", GREY_C: "#8D88A8", GREY_D: "#423F60", GREY_E: "#2A2844",
      WHITE: NIGHT.star,
      BLACK: NIGHT.bg,
      PINK: "#F49AD0",
      ORANGE: "#FF9A62",
    };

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

/** Where the design demos give a job to a different color. */
const ROLES: Partial<Record<Design, Partial<Record<string, string>>>> = {
  moonrise: { tangent: C.GOLD, iHat: C.BLUE, jHat: C.GOLD, vector: C.YELLOW },
  observatory: { tangent: C.GOLD, iHat: C.BLUE, jHat: C.GOLD, vector: C.YELLOW },
  hills: { tangent: C.YELLOW, iHat: C.GOLD, jHat: C.GREEN, vector: C.YELLOW },
  puzzle: { tangent: C.PURPLE, iHat: C.GREEN, jHat: C.PURPLE, vector: C.YELLOW },
  sketchbook: { tangent: C.GOLD, iHat: C.PURPLE, jHat: C.GREEN, vector: C.GOLD },
};

/** 3b1b conventions. */
const ROLE_COLORS = {
  iHat: C.GREEN,
  jHat: C.RED,
  vector: C.YELLOW,
  grid: MANIM.BLUE_D,
  axis: C.WHITE,
  graph: C.BLUE,
  derivative: C.GREEN,
  highlight: C.YELLOW,
  tangent: C.YELLOW,
};
export const ROLE: Record<keyof typeof ROLE_COLORS, string> = { ...ROLE_COLORS, ...(DESIGN && ROLES[DESIGN]) };
