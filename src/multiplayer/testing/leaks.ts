import type { AnyGame } from "../game";

/**
 * Does `message` (JSON bound for `viewer`) contain something only another player should know?
 * `viewer` is null for the projector, which has no secrets of its own.
 * Returns the id of the player whose secret leaked, or null. Two players who happen to hold the same
 * secret don't count: each may see their own.
 */
export function findLeak(
  def: AnyGame,
  state: unknown,
  playerIds: string[],
  viewer: string | null,
  message: string,
): string | null {
  const secretsFor = (id: string) => {
    const all = def.secretOf(state, id) as unknown;
    return (Array.isArray(all) ? (all as unknown[]) : [all]).flatMap((s) => {
      if (s === null || s === undefined) return [];
      // An object's fields without the braces, so it's still found inside a bigger object.
      const text = JSON.stringify(s);
      return [typeof s === "object" ? text.slice(1, -1) : text];
    });
  };
  const own = viewer === null ? [] : secretsFor(viewer);
  for (const id of playerIds) {
    if (id === viewer || (viewer !== null && def.sharesSecrets?.(state, id, viewer))) continue;
    if (secretsFor(id).some((secret) => !own.includes(secret) && contains(message, secret))) return id;
  }
  return null;
}

/** Like `includes`, but "n":1 isn't found inside "n":12. */
function contains(message: string, secret: string): boolean {
  for (let at = message.indexOf(secret); at >= 0; at = message.indexOf(secret, at + 1))
    if (!/\d$/.test(secret) || !/[\d.]/.test(message[at + secret.length] ?? "")) return true;
  return false;
}
