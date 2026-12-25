import { Mafs } from "mafs";
import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from "react";

const ASPECT = 16 / 9;

interface StageSize {
  width: number;
  height: number;
}

const StageContext = createContext<StageSize>({ width: 0, height: 0 });

/**
 * True inside a practice set, where a widescreen stage may grow taller on an upright phone. Everywhere else a stage
 * keeps its shape.
 */
export const TallStage = createContext(false);
/** The tallest it gets: width over height. */
const TALLEST = 0.68;

/** Size in pixels of the current Stage, for renderers that need explicit dimensions. */
export const useStageSize = () => useContext(StageContext);

/**
 * A letterboxed 16:9 frame, like a Manim scene. Fills the space it's given.
 * `aspect` changes the shape, e.g. 1 for a square board.
 * `overlay` is HTML laid over the scene, for TeX labels, buttons and so on.
 */
export function Stage({
  children,
  overlay,
  aspect = ASPECT,
}: {
  children: ReactNode;
  overlay?: ReactNode;
  aspect?: number;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<StageSize>({ width: 0, height: 0 });
  const tall = useContext(TallStage) && aspect === ASPECT;

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width: w, height: h } = entry.contentRect;
      const shape = tall ? Math.min(aspect, Math.max(TALLEST, w / h)) : aspect;
      const width = Math.floor(Math.min(w, h * shape));
      setSize({ width, height: Math.floor(width / shape) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [aspect, tall]);

  return (
    <div className="stage-wrap" ref={wrapRef}>
      {size.width > 0 && (
        <div className="stage" style={{ width: size.width, height: size.height }}>
          <StageContext.Provider value={size}>
            {children}
            {overlay && <div className="stage-overlay">{overlay}</div>}
          </StageContext.Provider>
        </div>
      )}
    </div>
  );
}

interface Scene2DProps {
  children: ReactNode;
  /** Visible x range. Default [-8, 8], which with 16:9 matches Manim's frame (≈14.2 × 8 units). */
  x?: [number, number];
  y?: [number, number];
  pan?: boolean;
  zoom?: boolean;
  onClick?: (point: [number, number]) => void;
}

/** A Mafs coordinate space that fills the Stage, with 3b1b defaults. */
export function Scene2D({ children, x = [-8, 8], y = [-4.5, 4.5], pan = false, zoom = false, onClick }: Scene2DProps) {
  const { width, height } = useStageSize();
  return (
    <Mafs
      width={width}
      height={height}
      viewBox={{ x, y, padding: 0 }}
      preserveAspectRatio="contain"
      pan={pan}
      zoom={zoom}
      onClick={onClick}
    >
      {children}
    </Mafs>
  );
}
