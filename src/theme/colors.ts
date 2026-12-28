/** The night palette. theme.css has the same colors for the page. */
const NIGHT = {
  bg: "#12101E", star: "#EAE6F5",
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
 * Manim's names for colors, in our own palette. Each hue has shades A (lightest) to E (darkest).
 * A hue stays in its family, because activities name them ("count the green pieces").
 */
export const MANIM = {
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

/** What each color means, in every activity. */
export const ROLE = {
  iHat: C.BLUE,
  jHat: C.GOLD,
  vector: C.YELLOW,
  grid: MANIM.BLUE_D,
  axis: C.WHITE,
  graph: C.BLUE,
  derivative: C.GREEN,
  highlight: C.YELLOW,
  tangent: C.GOLD,
};
