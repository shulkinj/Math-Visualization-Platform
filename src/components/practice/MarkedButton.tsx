import { motion } from "motion/react";
import type { MouseEvent, ReactNode } from "react";
import "./styles.css";

type Marking = "right" | "wrong" | null;

/** How long a right or wrong answer is shown before moving on, in ms. */
export const RIGHT_MS = 1100;
export const WRONG_MS = 800;

/** A choice that turns green and bounces when it's right, or red and shakes when it's wrong. */
export function MarkedButton({
  mark,
  moving,
  className = "",
  children,
  ...rest
}: {
  mark: Marking;
  /** It has just been chosen. */
  moving: boolean;
  className?: string;
  disabled?: boolean;
  onClick: (e: MouseEvent<HTMLButtonElement>) => void;
  children: ReactNode;
  "aria-pressed"?: boolean;
  /** Use this instead of `disabled` to keep the keyboard's place, and ignore the click. */
  "aria-disabled"?: boolean;
}) {
  return (
    <motion.button
      {...rest}
      className={`${className} ${mark ?? ""}`.trim()}
      animate={
        !moving || !mark ? { x: 0, scale: 1 } : mark === "right" ? { scale: [1, 1.04, 1] } : { x: [0, -9, 9, -6, 6, 0] }
      }
      transition={{ duration: 0.45 }}
    >
      {children}
      {mark && <Mark right={mark === "right"} />}
    </motion.button>
  );
}

/** A tick with a small burst, or a cross, drawn as if by hand. */
function Mark({ right }: { right: boolean }) {
  const draw = { initial: { pathLength: 0 }, animate: { pathLength: 1 } };
  return (
    <svg className="eqv-mark" viewBox="0 0 24 24" aria-hidden="true">
      {right &&
        Array.from({ length: 8 }, (_, i) => {
          const [x, y] = [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)];
          return (
            <motion.circle
              key={i}
              r={1.6}
              initial={{ cx: 12 + 8 * x, cy: 12 + 8 * y, opacity: 0 }}
              animate={{ cx: 12 + 22 * x, cy: 12 + 22 * y, opacity: [0, 1, 0] }}
              transition={{ duration: 0.6, delay: 0.2 }}
            />
          );
        })}
      <motion.path d={right ? "M5 13 L10 18 L19 6" : "M6 6 L18 18"} {...draw} transition={{ duration: 0.25 }} />
      {!right && <motion.path d="M18 6 L6 18" {...draw} transition={{ duration: 0.2, delay: 0.2 }} />}
    </svg>
  );
}
