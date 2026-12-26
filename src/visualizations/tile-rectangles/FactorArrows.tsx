import { motion } from "motion/react";
import { useLayoutEffect, useState, type RefObject } from "react";
import { smooth } from "../../core/animation";

interface Arrow {
  side: "w" | "h";
  d: string;
  head: string;
}

/**
 * Curved arrows from each factor in the header (elements with data-factor="w" /
 * "h") to the matching side label on the board (data-side="w" / "h"), showing
 * that each factor is the length of one side. Drawn once the braces have slid in.
 */
export function FactorArrows({
  rootRef,
  colors,
  delay = 1.1,
  layoutKey,
}: {
  rootRef: RefObject<HTMLDivElement | null>;
  colors: { w: string; h: string };
  delay?: number;
  /** Measure again when this changes, e.g. when the board is redrawn at another scale. */
  layoutKey?: string | number;
}) {
  const [arrows, setArrows] = useState<Arrow[]>([]);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const measure = () => {
      const base = root.getBoundingClientRect();
      const out: Arrow[] = [];
      for (const side of ["w", "h"] as const) {
        const from = root.querySelector(`[data-factor="${side}"]`)?.getBoundingClientRect();
        const to = root.querySelector(`[data-side="${side}"]`)?.getBoundingClientRect();
        if (!from || !to || !to.width) continue;
        const x0 = from.left + from.width / 2 - base.left;
        const y0 = from.bottom - base.top + 4;
        // Each arrow ends with a straight run aimed square at its side, so the tip points at it:
        // the width label sits above the top edge, so that arrow comes straight down into it;
        // the height label sits left of the left edge, so that arrow swings round and points right
        // at the edge just above its label.
        const w = side === "w";
        const x1 = w ? to.left + to.width / 2 - base.left : to.right - base.left + 4;
        const y1 = w ? to.top - base.top - 6 : to.top - base.top - Math.max(14, to.height * 0.6);
        const [dx, dy] = w ? [0, 1] : [1, 0]; // direction the tip points
        const lead = w ? Math.max(14, (y1 - y0) * 0.6) : Math.min(40, Math.max(14, x1 - 4));
        const [c2x, c2y] = [x1 - dx * lead, y1 - dy * lead];
        const [c1x, c1y] = w ? [x0, y0 + lead * 0.5] : [c2x, y0];
        const ang = Math.atan2(dy, dx);
        const s = 9;
        const p = (a: number) => `${x1 - s * Math.cos(ang + a)},${y1 - s * Math.sin(ang + a)}`;
        const d = `M${x0},${y0} C${c1x},${c1y} ${c2x},${c2y} ${x1},${y1}`;
        out.push({ side, d, head: `M${p(0.45)} L${x1},${y1} L${p(-0.45)}` });
      }
      setArrows(out);
    };
    // The braces slide in over about a second: measure again once they've settled, and on resize.
    measure();
    const t = window.setTimeout(measure, delay * 1000 + 100);
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    const board = root.querySelector(".tb-svg");
    if (board) ro.observe(board);
    return () => {
      window.clearTimeout(t);
      ro.disconnect();
    };
  }, [rootRef, delay, layoutKey]);

  return (
    <svg className="tr-arrows" aria-hidden="true">
      {arrows.map((a, i) => (
        <g key={a.side} stroke={colors[a.side]}>
          <motion.path
            d={a.d}
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.8, ease: smooth, delay: delay + i * 0.35 }}
          />
          <motion.path
            d={a.head}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2, delay: delay + i * 0.35 + 0.7 }}
          />
        </g>
      ))}
    </svg>
  );
}
