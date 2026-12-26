/** Turns a view's short strings back into a map. Bots and screens both start here. */
import { across, unpackClaim, unpackOwners, unpackPlanes, unpackValues, type Land, type ZoneEvent } from "./map";
import type { PlayedClaim } from "./resolve";
import type { Common } from "./views";

export const readLand = ({ half, owners, values }: Pick<Common, "half" | "owners" | "values">): Land => ({
  half,
  owner: unpackOwners(owners),
  value: unpackValues(values, across(half) ** 2),
});

export const readZone = (zone: Common["zone"]): ZoneEvent | null =>
  zone ? { kind: zone.kind, planes: unpackPlanes(zone.planes) } : null;

export function readClaim(view: Pick<Common, "roster" | "groups">, text: string): PlayedClaim {
  const c = unpackClaim(text);
  const group = view.roster[c.seat][1];
  return { ...c, group, reach: view.groups[group][2] };
}
