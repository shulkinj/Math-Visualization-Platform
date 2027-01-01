export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}
const MARGIN = 8;

/** Where a note goes: above what it's about, or below if there's no room, and never off the screen. */
export function placeNote(
  about: Box,
  note: { width: number; height: number },
  screen: { width: number; height: number },
) {
  const keep = (at: number, size: number, room: number) => Math.max(MARGIN, Math.min(room - size - MARGIN, at));
  const above = about.top - note.height - MARGIN;
  return {
    left: keep(about.left + (about.width - note.width) / 2, note.width, screen.width),
    top: keep(above >= MARGIN ? above : about.top + about.height + MARGIN, note.height, screen.height),
  };
}
