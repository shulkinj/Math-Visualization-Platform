/** Slows down anyone sending far more than a class would. Each shell provides its own way of counting. */
export interface Limits {
  /** False when this key has had too many lately. */
  allow(what: "sign-in" | "work" | "report", key: string): Promise<boolean>;
}

/**
 * In any minute. A whole school can share one internet address, so sign-in allows for several classes arriving at
 * the bell. Guessing a card is hopeless at any speed: this protects the site, not the cards.
 * Reports are few, even from a whole school.
 */
export const PER_MINUTE = { "sign-in": 300, work: 120, report: 20 } as const;
