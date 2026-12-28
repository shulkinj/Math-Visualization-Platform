/** A panel in CSS pixels, from the top left. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const MAX_PANELS = 4;
/** At this shape or wider, three panels go in one row. */
export const WIDE = 2.2;

function check(count: number): void {
  if (!Number.isInteger(count) || count < 0 || count > MAX_PANELS)
    throw new RangeError(`A stage has 0 to ${MAX_PANELS} panels, not ${count}`);
}

/** 1 fills the space, 2 sit side by side, 3 make a row or a triangle, and 4 make a square. */
export function layoutPanels(count: number, width: number, height: number, gap = 0): Rect[] {
  check(count);
  if (count === 0) return [];
  const columns = count === 4 ? 2 : count === 3 && width / height < WIDE ? 2 : count;
  const rows = Math.ceil(count / columns);
  const w = Math.max(0, (width - gap * (columns - 1)) / columns);
  const h = Math.max(0, (height - gap * (rows - 1)) / rows);
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / columns);
    const inRow = Math.min(columns, count - row * columns);
    const left = (width - inRow * w - (inRow - 1) * gap) / 2;
    return { x: left + (i % columns) * (w + gap), y: row * (h + gap), width: w, height: h };
  });
}

/** One big panel, with the others in a strip on the right, or underneath if the space is tall. Keeps their order. */
export function focusLayout(count: number, focusIndex: number, width: number, height: number, gap = 0): Rect[] {
  check(count);
  if (count <= 1) return layoutPanels(count, width, height, gap);
  if (!Number.isInteger(focusIndex) || focusIndex < 0 || focusIndex >= count)
    throw new RangeError(`No panel ${focusIndex} of ${count}`);
  // Work as if the strip is on the right, and turn the answer around for a tall space.
  const wide = width >= height;
  const [long, short] = wide ? [width, height] : [height, width];
  const others = count - 1;
  const strip = Math.max(0, (long - gap) * 0.24);
  const room = Math.max(0, (short - gap * (others - 1)) / others);
  const each = Math.min(room, strip * (wide ? 0.75 : 1.5));
  const top = (short - others * each - (others - 1) * gap) / 2;
  let next = 0;
  return Array.from({ length: count }, (_, i) => {
    const [a, b, along, across] =
      i === focusIndex
        ? [0, 0, Math.max(0, long - gap - strip), short]
        : [long - strip, top + next++ * (each + gap), strip, each];
    return wide ? { x: a, y: b, width: along, height: across } : { x: b, y: a, width: across, height: along };
  });
}

export const panelAt = (rects: readonly Rect[], x: number, y: number): number =>
  rects.findIndex((r) => x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height);
