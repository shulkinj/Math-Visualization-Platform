import { Mafs } from "mafs";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useCameraView, type BoardCamera } from "./camera";
import "./camera.css";

export interface Frame {
  width: number;
  height: number;
  /** Pixels per square, and the board point in the middle. */
  unit: number;
  x: number;
  y: number;
  /** Pixels on the page to pixels in the canvas. */
  sharp: number;
  /** Milliseconds, for anything that moves. */
  now: number;
}

/** How soon to paint again: only when something changes, gently for backgrounds, or every frame. */
export type Pace = "still" | "gentle" | "busy";
export type Paint = (g: CanvasRenderingContext2D, frame: Frame) => Pace;

interface CameraBoardProps {
  camera: BoardCamera;
  /** Draws the canvas underneath, in page pixels. It's called again when the camera moves or a new function is given. */
  paint: Paint;
  /** SVG in board coordinates, over the canvas: HalfPlaneLayer, or anything that uses useBoardPixels. */
  children?: ReactNode;
  /** HTML over everything. Position it with `camera.toPixels`. */
  overlay?: ReactNode;
  /** A click or tap, at the nearest whole-number point on the board. */
  onTap?: (point: [number, number]) => void;
  /**
   * A drag started here, in board coordinates. Return a function to take the drag over (it gets every position), or
   * nothing to let it pan the camera. `reach` is a comfortable finger's width, in squares.
   */
  onGrab?: (point: [number, number], reach: number) => ((point: [number, number]) => void) | undefined;
  label: string;
}

const GENTLE_MS = 45;
/** Sharper than this costs a lot and shows little. */
const SHARPEST = 1.5;
const SLIP = 6;

/** A big board you can drag, pinch and zoom, painted on a canvas so that thousands of points stay smooth. */
export function CameraBoard({ camera, paint, children, overlay, onTap, onGrab, label }: CameraBoardProps) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<[number, number]>([0, 0]);

  useLayoutEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(([entry]) => {
      const w = Math.floor(entry.contentRect.width);
      const h = Math.floor(entry.contentRect.height);
      if (w < 2 || h < 2) return;
      camera.resize(w, h);
      setSize([w, h]);
    });
    ro.observe(el);
    return () => (ro.disconnect(), camera.stop());
  }, [camera]);

  const latest = useRef(paint);
  const changed = useRef(true);
  useEffect(() => {
    latest.current = paint;
    changed.current = true;
  }, [paint]);
  useEffect(() => {
    const c = canvas.current;
    const g = c?.getContext("2d");
    const [w, h] = size;
    if (!c || !g || !w) return;
    const sharp = Math.min(SHARPEST, devicePixelRatio || 1);
    c.width = Math.round(w * sharp);
    c.height = Math.round(h * sharp);
    changed.current = true;
    let pace: Pace = "still";
    let last = 0;
    let frame = 0;
    const off = camera.subscribe(() => void (changed.current = true));
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      if (!changed.current && (pace === "still" || (pace === "gentle" && now - last < GENTLE_MS))) return;
      changed.current = false;
      last = now;
      g.setTransform(sharp, 0, 0, sharp, 0, 0);
      pace = latest.current(g, { ...camera.get(), width: w, height: h, sharp, now });
    };
    frame = requestAnimationFrame(loop);
    return () => (cancelAnimationFrame(frame), off());
  }, [camera, size]);

  // ---------- Fingers and mice ----------

  const act = useRef({ onTap, onGrab });
  useEffect(() => {
    act.current = { onTap, onGrab };
  });
  useEffect(() => {
    const el = box.current!;
    const down = new Map<number, { x: number; y: number }>();
    let start: { x: number; y: number } | null = null;
    let moved = false;
    let grabbed: ((p: [number, number]) => void) | undefined;
    const at = (e: MouseEvent) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.x, y: e.clientY - r.y };
    };
    const ours = (e: Event) => !(e.target as Element).closest(".cb-overlay button, .cb-overlay a, .cb-solid");
    const spread = () => {
      const [a, b] = [...down.values()];
      return { gap: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    };
    const onDown = (e: PointerEvent) => {
      if (!ours(e) || (e.pointerType === "mouse" && e.button !== 0)) return;
      const p = at(e);
      down.set(e.pointerId, p);
      el.setPointerCapture(e.pointerId);
      if (down.size === 1) {
        start = p;
        moved = false;
        grabbed = act.current.onGrab?.(
          camera.toBoard(p.x, p.y),
          (e.pointerType === "touch" ? 26 : 16) / camera.get().unit,
        );
      } else {
        grabbed = undefined;
        moved = true;
      }
    };
    const onMove = (e: PointerEvent) => {
      const before = down.get(e.pointerId);
      if (!before) return;
      const p = at(e);
      if (down.size === 2) {
        const a = spread();
        down.set(e.pointerId, p);
        const b = spread();
        camera.panBy(b.x - a.x, b.y - a.y);
        if (a.gap > 0) camera.zoomAt(b.gap / a.gap, b.x, b.y);
        return;
      }
      if (!moved && start && Math.hypot(p.x - start.x, p.y - start.y) < SLIP) return;
      moved = true;
      down.set(e.pointerId, p);
      if (grabbed) grabbed(camera.toBoard(p.x, p.y));
      else camera.panBy(p.x - before.x, p.y - before.y);
    };
    const onUp = (e: PointerEvent) => {
      if (!down.delete(e.pointerId)) return;
      if (down.size) return;
      grabbed = undefined;
      if (moved || e.type === "pointercancel") return;
      const p = at(e);
      const [x, y] = camera.toBoard(p.x, p.y).map((n) => Math.round(n) + 0);
      if (Math.abs(x) <= camera.half && Math.abs(y) <= camera.half) act.current.onTap?.([x, y]);
    };
    const onWheel = (e: WheelEvent) => {
      if (!ours(e)) return;
      e.preventDefault();
      const p = at(e);
      camera.zoomAt(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.006), p.x, p.y);
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("wheel", onWheel);
    };
  }, [camera]);

  return (
    <div ref={box} className="cb" role="application" aria-label={label}>
      <canvas ref={canvas} className="cb-canvas" aria-hidden="true" />
      {size[0] > 0 && children && (
        <div className="cb-svg">
          <Vectors camera={camera} size={size}>
            {children}
          </Vectors>
        </div>
      )}
      <div className="cb-overlay">{size[0] > 0 && overlay}</div>
    </div>
  );
}

/** The SVG layer, kept in step with the camera. */
function Vectors({
  camera,
  size: [w, h],
  children,
}: {
  camera: BoardCamera;
  size: [number, number];
  children: ReactNode;
}) {
  const { x, y, unit } = useCameraView(camera);
  return (
    <Mafs
      width={w}
      height={h}
      viewBox={{ x: [x - w / unit / 2, x + w / unit / 2], y: [y - h / unit / 2, y + h / unit / 2], padding: 0 }}
      preserveAspectRatio="contain"
      pan={false}
      zoom={false}
    >
      {children}
    </Mafs>
  );
}
