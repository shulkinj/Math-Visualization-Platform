import { gcd } from "./logic";

/** Key for a cut at j/d that survives splits and groups, so lines that stay put don't redraw. */
export const cutKey = (j: number, d: number) => {
  const g = gcd(j, d);
  return `${j / g}/${d / g}`;
};
