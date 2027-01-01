import type { ComponentProps } from "react";
import { useWhy } from "./useWhy";

export interface WhyButtonProps extends ComponentProps<"button"> {
  /** Why it can't be used now. It looks switched off, and pressing it says this. Nothing else happens. */
  why?: string | false | null;
}

/** A button that explains itself when it can't be used. Keep `disabled` for the moment while something moves. */
export function WhyButton({ why, className = "", onClick, children, ...rest }: WhyButtonProps) {
  const { say, note } = useWhy();
  return (
    <>
      <button
        type="button"
        {...rest}
        className={`${className}${why ? " why-off" : ""}`.trim() || undefined}
        aria-disabled={why ? true : undefined}
        onClick={why ? (e) => say(why, e.currentTarget) : onClick}
      >
        {children}
      </button>
      {note}
    </>
  );
}
