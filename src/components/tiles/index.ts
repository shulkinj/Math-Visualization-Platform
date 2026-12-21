/**
 * Reusable algebra-tiles UI. Pair with the engine in core/tiles.
 *
 *   const board = useTileBoard();
 *   <Stage><TileBoard system={X_TILES} tiles={board.tiles} onChange={board.set} pool={{ x2: 1, x: 5, "1": 6 }} reveal /></Stage>
 *
 * Wrap in <MotionConfig reducedMotion="user"> so the brace animation respects reduced-motion settings.
 */
export { AreaModelOverlay, type AreaModelOverlayProps } from "./AreaModelOverlay";
export { BOARD, TILE_COLORS, tileColor, trayLayout, UNIT, type TrayItemLayout } from "./boardLayout";
export { Braces, type BracesProps } from "./Braces";
export { TileBoard, type TileBoardProps } from "./TileBoard";
export { TileView, type TileViewProps } from "./TileView";
export { Tray, type TrayProps } from "./Tray";
export { useTileBoard, type TileBoardState } from "./useTileBoard";
