import { useSyncExternalStore } from "react";

/** Animations that go with each topic. Choosing a topic again shows the next of its own. */
const TOPICS: Record<string, string[]> = {
  Arithmetic: ["tree", "pendulum", "mobius"], // doubling, common multiples, halving
  Algebra: ["parabola", "mandelbrot", "caustic"], // quadratics, z² + c, curves
  "Linear Algebra": ["tesseract", "hopf", "cell24", "belt"], // four dimensions, and rotations
  Calculus: ["lorenz", "caustic", "pendulum"], // differential equations, envelopes, motion
};

/** What the page shows of the animation: its name, its Wikipedia page, and whether it's paused. */
export interface Now { name: string; wiki: string }
interface State {
  /** One animation's id, or null for a different one each visit. The demo page can choose it. */
  only: string | null;
  topic: string | null;
  /** How many times each topic has been chosen. */
  turns: Record<string, number>;
  now: Now | null;
  paused: boolean;
}

const isId = (x: unknown): x is string => typeof x === "string" && /^[a-z0-9]{1,20}$/.test(x) && x !== "all";

function first(): string | null {
  if (typeof document === "undefined") return null;
  // The demo page names its frame like "design-demo:moonrise?scene=hopf". Otherwise, try ?design=moonrise&scene=hopf.
  const id = new URLSearchParams(window.name.split("?")[1] ?? "").get("scene") ?? new URLSearchParams(location.search).get("scene");
  return isId(id) ? id : null;
}

/** Each visit starts somewhere else. */
const visit = Math.random();
let state: State = { only: first(), topic: null, turns: {}, now: null, paused: false };
const listeners = new Set<() => void>();
const set = (next: Partial<State>) => {
  state = { ...state, ...next };
  listeners.forEach((tell) => tell());
};

/** The home page says which topic is chosen. */
export function setSkyTopic(topic: string | null) {
  if (topic === state.topic) return;
  set({ topic, turns: topic ? { ...state.turns, [topic]: (state.turns[topic] ?? -1) + 1 } : state.turns });
}
export const setSkyNow = (now: Now | null) => set({ now });
export const setSkyPaused = (paused: boolean) => set({ paused });

/** Which of these animations to show. */
export function chooseScene(ids: string[], { only, topic, turns }: State): string {
  if (only && ids.includes(only)) return only;
  const own = topic ? TOPICS[topic] : undefined;
  if (own) return own[(Math.floor(visit * own.length) + (turns[topic!] ?? 0)) % own.length]!;
  return ids[Math.floor(visit * ids.length)]!;
}

export const useSky = () =>
  useSyncExternalStore((tell) => (listeners.add(tell), () => listeners.delete(tell)), () => state);

if (typeof document !== "undefined" && window.name.startsWith("design-demo:"))
  window.addEventListener("message", (e) => {
    if (e.source === window.parent && e.data?.sky) set({ only: isId(e.data.sky.scene) ? e.data.sky.scene : null });
  });
