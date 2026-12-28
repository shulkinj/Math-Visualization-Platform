/** Draws `core/engine3d` scenes. three.js is loaded only when a stage first appears. See docs/ENGINE3D.md. */
export { MultiStage3D, type MultiStage3DProps, type StageHandle, type StageViewport } from "./MultiStage3D";
export { Stage3D, type Stage3DProps } from "./Stage3D";
export { drawMark } from "./marks";
export { useStageDescription } from "./useStageDescription";
export { detectGraphics, type Graphics } from "./detect";
export { lastDisposal } from "./engine";
export type { Layout, RendererChoice, StageStats } from "./engine";
export { BEACON_COLOR, FLOORS, NAVY, SOLID, TILE } from "./look";
