/** Reads a list of whole numbers sent by anyone at all. Null unless it's exactly that, and within these limits. */
export function wholeNumbers(
  raw: unknown,
  { least = 1, most, from, to }: { least?: number; most: number; from: number; to: number },
): number[] | null {
  if (!Array.isArray(raw) || raw.length < least || raw.length > most) return null;
  const list: unknown[] = [...raw];
  return list.every((n) => Number.isInteger(n) && (n as number) >= from && (n as number) <= to)
    ? (list as number[])
    : null;
}
