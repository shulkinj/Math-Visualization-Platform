import { Mafs } from "mafs";
import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from "react";

const ASPECT = 16 / 9;

interface StageSize {
  width: number;
  height: number;
  /** Upright, as on a phone. The stage also has the CSS class "tall", for rearranging things to fit. */
  tall: boolean;
}

const StageContext = createContext<StageSize>({ width: 0, height: 0, tall: false });

/** Room at least this much taller than wide is filled completely, instead of letterboxing a tiny widescreen stage. */
const UPRIGHT = 0.9;

/** True inside a practice set, where a widescreen stage takes any shape between upright and widescreen too. */
export const TallStage = createContext(false);
/** Size in pixels of the current Stage, for renderers that need explicit dimensions. */
export const useStageSize = () => useContext(StageContext);

/** A font size that grows with the stage: its height over `divisor`. An upright stage is sized by its width instead. */
export function useStageFont(divisor: number, min: number): number {
  const { width, height, tall } = useStageSize();
  return tall ? Math.max(15, Math.min(width / 40, height / divisor)) : Math.max(min, height / divisor);
}

/**
 * A letterboxed 16:9 frame, like a Manim scene. Fills the space it's given, and all of it on an upright phone.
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
  const [size, setSize] = useState<StageSize>({ width: 0, height: 0, tall: false });
  const anyShape = useContext(TallStage);

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width: w, height: h } = entry.contentRect;
      const tall = aspect === ASPECT && w / h < UPRIGHT;
      const shape = tall || (anyShape && aspect === ASPECT) ? Math.min(aspect, w / h) : aspect;
      const width = Math.floor(Math.min(w, h * shape));
      setSize({ width, height: Math.floor(width / shape), tall });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [aspect, anyShape]);

  return (
    <div className="stage-wrap" ref={wrapRef}>
      {size.width > 0 && (
        <div className={`stage${size.tall ? " tall" : ""}`} style={{ width: size.width, height: size.height }}>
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
