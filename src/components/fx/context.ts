import { createContext, useContext } from "react";

export interface Fx {
  calm: boolean;
  /** Sparks from the middle of an element. */
  burst(from: Element | null, options?: { count?: number; colors?: "gold" | "party" | string[]; speed?: number }): void;
  /** Slow confetti from the top. */
  confetti(): void;
}

export const FxContext = createContext<Fx>({ calm: true, burst: () => {}, confetti: () => {} });
export const useFx = () => useContext(FxContext);
