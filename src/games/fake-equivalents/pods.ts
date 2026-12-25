/** Voting pods: small groups that see the same cards. */
import { shuffle } from "../../core/math";
import type { Player } from "./state";

/**
 * How many pods. It aims for one seat under the maximum (29 players and pods of 6 make 5, 5, 5, 5, 5, 4),
 * but never makes pods of fewer than three when bigger ones would fit.
 */
export function podCount(players: number, max: number): number {
  if (players <= max) return Math.min(1, players);
  const fewest = Math.ceil(players / max);
  return Math.max(fewest, Math.min(Math.ceil(players / (max - 1)), Math.floor(players / 3)));
}

export function votingPods(
  players: readonly Pick<Player, "id" | "teamId">[],
  max: number,
  rng: () => number,
): string[][] {
  if (!players.length) return [];
  const order = shuffle(rng, players);
  // Teammates can't vote for each other, so half a pod at most comes from one team. Otherwise a pod could
  // have nobody left to fool.
  const most = Math.max(1, Math.floor(max / 2));
  const teams = new Map<string, typeof order>();
  for (const p of order) teams.set(p.teamId ?? "", [...(teams.get(p.teamId ?? "") ?? []), p]);
  const units: { team: string; ids: string[] }[] = [];
  for (const [team, members] of teams) {
    if (!team) units.push(...members.map((p) => ({ team: "", ids: [p.id] })));
    else {
      const parts = Math.ceil(members.length / most);
      for (let i = 0; i < parts; i++)
        units.push({ team, ids: members.filter((_, j) => j % parts === i).map((p) => p.id) });
    }
  }
  let count = podCount(players.length, max);
  if (teams.size > 1 || !teams.has(""))
    count = Math.max(Math.ceil(players.length / max), Math.min(count, Math.floor(units.length / 2) || 1));

  const pods = Array.from({ length: count }, () => ({ ids: [] as string[], teams: new Set<string>() }));
  // Biggest groups first. Each goes to the emptiest pod, one without its team if there is one.
  const place = ({ team, ids }: (typeof units)[number]): void => {
    const open = pods.filter((p) => p.ids.length + ids.length <= max);
    if (!open.length) return ids.forEach((id) => place({ team, ids: [id] }));
    const mixed = open.filter((p) => !team || !p.teams.has(team));
    const pod = (mixed.length ? mixed : open).reduce((a, b) => (b.ids.length < a.ids.length ? b : a));
    pod.ids.push(...ids);
    if (team) pod.teams.add(team);
  };
  units.sort((a, b) => b.ids.length - a.ids.length).forEach(place);
  return pods.map((p) => p.ids);
}
