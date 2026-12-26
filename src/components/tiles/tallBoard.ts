import { displayValue, sizeOf, type TileSystem } from "../../core/tiles";
import { BOARD, UNIT, type TrayItemLayout } from "./boardLayout";

interface Size {
  w: number;
  h: number;
}
interface Rect extends Size {
  x: number;
  y: number;
}

export interface BoardView {
  /** Everything here is in unit squares. */
  size: Size;
  build: Rect;
  tray: Rect;
  /** Pixels per unit square. */
  scale: number;
  canZoomIn: boolean;
  canZoomOut: boolean;
}

/** Around the build area: the braces and their labels go above and to the left. */
const MARGIN = { left: 3, top: 2.1, right: 0.5, bottom: 0.4 };
/** Room for those labels in pixels, however small the tiles are. */
const LABEL_PX = { left: 80, top: 48 };
const TRAY_PX = 104;
/** Unit squares never get bigger than this, in pixels. */
const BIGGEST = 48;
export const ZOOM_STEP = 1.3;

/**
 * The board on an upright phone: the build area on top and the tray along the bottom. Zooming changes how many unit
 * squares fit, but never so few that something in use would be off the board, so there's no need to scroll around.
 */
export function tallBoard(px: Size, inUse: Size, comfortable: Size, zoom: number): BoardView {
  // The labels stay readable when the tiles are small, so their margins have a least size in pixels too.
  const fitWidth = (w: number) =>
    Math.min(px.w / (MARGIN.left + w + MARGIN.right), (px.w - LABEL_PX.left) / (w + MARGIN.right));
  const boardH = Math.max(LABEL_PX.top + 30, px.h - TRAY_PX);
  const fit = (s: Size) =>
    Math.min(
      fitWidth(s.w),
      boardH / (MARGIN.top + s.h + MARGIN.bottom),
      (boardH - LABEL_PX.top) / (s.h + MARGIN.bottom),
    );
  const most = Math.min(BIGGEST, fit(inUse));
  const least = Math.min(most, fitWidth(BOARD.build.w));
  const clamp = (v: number) => Math.min(most, Math.max(least, v));
  const start = clamp(fit(comfortable));
  const scale = clamp(start * zoom);
  const size = { w: px.w / scale, h: px.h / scale };
  const trayH = TRAY_PX / scale;
  const trayY = size.h - trayH;
  const left = Math.max(MARGIN.left, LABEL_PX.left / scale);
  const top = Math.max(MARGIN.top, LABEL_PX.top / scale);
  return {
    size,
    build: {
      x: left,
      y: top,
      w: size.w - left - MARGIN.right,
      h: Math.max(1, trayY - top - MARGIN.bottom),
    },
    // Room on the right for the zoom buttons.
    tray: { x: 14 / scale, y: trayY + 10 / scale, w: size.w - 74 / scale, h: trayH - 20 / scale },
    scale,
    canZoomIn: scale < most - 0.01,
    canZoomOut: scale > least + 0.01,
  };
}

/** One tile of each kind side by side, shrunk to fit, each with room for its count (`countW`, in user units). */
export function trayRow(system: TileSystem, tray: Rect, countW: number): TrayItemLayout[] {
  const sizes = system.kinds.map((k) => {
    const s = sizeOf(system, k.id, false);
    return { kind: k.id, w: displayValue(system, s.w) * UNIT, h: displayValue(system, s.h) * UNIT };
  });
  const room = tray.w * UNIT - countW * sizes.length;
  const total = sizes.reduce((a, s) => a + s.w, 0);
  const scale = Math.min(1, (tray.h * UNIT) / Math.max(...sizes.map((s) => s.h)), room / total);
  const gap = Math.max(0, room - total * scale) / sizes.length;
  let x = tray.x * UNIT;
  return sizes.map((s) => {
    const item = {
      ...s,
      x,
      y: (tray.y + tray.h / 2) * UNIT - (s.h * scale) / 2,
      w: s.w * scale,
      h: s.h * scale,
      scale,
    };
    x += item.w + countW + gap;
    return item;
  });
}
