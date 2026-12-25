/** Split a class into the fewest pods of at most `max`, with sizes as even as possible: 29 by 6 gives 6, 6, 6, 6, 5. */
export function splitIntoPods<T>(players: readonly T[], max: number): T[][] {
  if (players.length === 0) return [];
  const count = Math.ceil(players.length / max);
  const small = Math.floor(players.length / count);
  const extra = players.length % count;
  const pods: T[][] = [];
  let at = 0;
  for (let i = 0; i < count; i++) {
    const size = small + (i < extra ? 1 : 0);
    pods.push(players.slice(at, at + size));
    at += size;
  }
  return pods;
}
