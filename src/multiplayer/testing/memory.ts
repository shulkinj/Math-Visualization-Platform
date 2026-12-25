import type { KeyValue } from "../transport";

/** A stand-in for localStorage or sessionStorage. */
export function memoryStorage(): KeyValue & { size(): number; dump(): string } {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
    size: () => map.size,
    dump: () => JSON.stringify([...map]),
  };
}

/** Wait until `check` returns something truthy, and return it. */
export async function until<T>(check: () => T, what = "condition", ms = 5000): Promise<NonNullable<T>> {
  const end = Date.now() + ms;
  for (;;) {
    const v = check();
    if (v) return v as NonNullable<T>;
    if (Date.now() > end) throw new Error(`Timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 5));
  }
}
