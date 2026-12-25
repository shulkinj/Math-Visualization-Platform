import { Coordinates } from "mafs";
import type { ReactNode } from "react";
import { Scene2D, Stage } from "../Stage";

interface BoardProps {
  children?: ReactNode;
  /** HTML laid over the board. */
  overlay?: ReactNode;
  /** The board shows -size..size on both axes. Default 10. */
  size?: number;
  /** Number every nth grid line. Default 2. */
  labelEvery?: number;
  /**
   * Called with the nearest whole-number point when someone clicks or taps the board.
   * Leave it out for a read-only board.
   */
  onPick?: (point: [number, number]) => void;
  /** What the board shows, for screen readers. */
  label?: string;
}

/** Room past the last grid line, so points on the edge aren't cut off. */
const MARGIN = 0.7;

/** A square coordinate board with a grid and numbered axes, in the Manim theme. */
export function Board({ children, overlay, size = 10, labelEvery = 2, onPick, label }: BoardProps) {
  const range: [number, number] = [-size - MARGIN, size + MARGIN];
  const numbers = (n: number) => (n % labelEvery === 0 && Math.abs(n) <= size ? n : "");
  const clamp = (n: number) => Math.max(-size, Math.min(size, Math.round(n))) + 0; // "+ 0" turns -0 into 0
  return (
    <Stage aspect={1} overlay={overlay}>
      <div role="img" aria-label={label} style={{ touchAction: onPick ? "none" : undefined }}>
        <Scene2D x={range} y={range} onClick={onPick && (([x, y]) => onPick([clamp(x), clamp(y)]))}>
          <Coordinates.Cartesian xAxis={{ lines: 1, labels: numbers }} yAxis={{ lines: 1, labels: numbers }} />
          {children}
        </Scene2D>
      </div>
    </Stage>
  );
}
