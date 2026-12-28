/**
 * Design demos. Each is the whole real site in a different look: this file picks one, colors.ts and designs/*.css
 * dress the site in it, and app/HomeArt.tsx adds the home page's scenery. Without one, the site looks as it always has.
 *
 * Try one with `npm run dev` and an address like http://localhost:5173/?design=observatory#/
 */
export const DESIGNS = ["moonrise", "observatory", "hills", "puzzle", "sketchbook"] as const;
export type Design = (typeof DESIGNS)[number];

function choose(): Design | null {
  if (typeof document === "undefined") return null; // the server and the tests
  const name =
    /^design-demo:(\w+)/.exec(window.name)?.[1] ??
    new URLSearchParams(location.search).get("design") ??
    import.meta.env.VITE_DESIGN;
  return DESIGNS.find((d) => d === name) ?? null;
}

export const DESIGN = choose();

if (DESIGN) document.documentElement.dataset.design = DESIGN;

// The demo page shows the site in a frame, and keeps your place when you switch designs.
if (typeof document !== "undefined" && window.name.startsWith("design-demo:")) {
  // Checked on a timer, because the router changes the address without an event.
  let told = "";
  setInterval(() => {
    if (location.hash !== told) window.parent.postMessage({ designDemoAt: (told = location.hash) }, "*");
  }, 200);
}
