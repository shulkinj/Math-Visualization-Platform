import { useEffect, useRef } from "react";
import { useCameraView, type BoardCamera } from "./camera";

interface MinimapProps {
  camera: BoardCamera;
  /** Width and height in pixels. */
  size?: number;
  /** Draws the whole board, `unit` pixels to a square, with the middle of the board at (size/2, size/2). */
  paint: (g: CanvasRenderingContext2D, unit: number, size: number) => void;
}

/** The whole board in a corner, with a frame around what the camera shows. Press or drag to look somewhere else. */
export function Minimap({ camera, size = 120, paint }: MinimapProps) {
  const { unit } = useCameraView(camera);
  // With the whole board in view already, there's nothing to add.
  return unit > camera.least * 1.02 ? <Corner camera={camera} size={size} paint={paint} /> : null;
}

function Corner({ camera, size, paint }: Required<MinimapProps>) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useCameraView(camera);
  const unit = size / (2 * camera.half + 1);
  useEffect(() => {
    const c = canvas.current!;
    const sharp = Math.min(2, devicePixelRatio || 1);
    c.width = size * sharp;
    c.height = size * sharp;
    const g = c.getContext("2d")!;
    g.setTransform(sharp, 0, 0, sharp, 0, 0);
    paint(g, unit, size);
  }, [paint, unit, size]);
  const go = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    camera.centerOn((e.clientX - r.x - size / 2) / unit, (size / 2 - (e.clientY - r.y)) / unit);
  };
  const w = Math.min(size, (camera.width / view.unit) * unit);
  const h = Math.min(size, (camera.height / view.unit) * unit);
  const clamp = (n: number, room: number) => Math.max(0, Math.min(size - room, n));
  return (
    <div
      className="cb-minimap cb-solid"
      style={{ width: size, height: size }}
      aria-hidden="true"
      onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), go(e))}
      onPointerMove={(e) => e.buttons > 0 && go(e)}
    >
      <canvas ref={canvas} />
      <i
        style={{
          width: w,
          height: h,
          transform: `translate(${clamp(size / 2 + view.x * unit - w / 2, w)}px, ${clamp(size / 2 - view.y * unit - h / 2, h)}px)`,
        }}
      />
    </div>
  );
}
