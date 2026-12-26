import { useEffect, useState } from "react";
import { play, useFx } from "../../components/fx";
import type { Award, AwardId } from "./debrief";
import type { Common } from "./views";
import { after, GroupTag, hasTeams, SeatTag } from "./ui";

export const AWARDS: Record<AwardId, { icon: string; title: string; why: (n: number) => string }> = {
  cartographer: { icon: "🗺️", title: "Cartographer", why: (n) => `Most land value: ${n}` },
  tightest: { icon: "📐", title: "Tightest Fence", why: (n) => `Won ${n} in value for every 10 points claimed` },
  boom: { icon: "✨", title: "Boom Baron", why: (n) => `${n} extra from booms` },
  tide: { icon: "🌊", title: "Tide Turner", why: (n) => `Most contested points won: ${n}` },
  frontier: { icon: "🧭", title: "Frontier", why: (n) => `Biggest expansion in one round: ${n} ${n === 1 ? "point" : "points"}` },
}; // prettier-ignore

/** Room to name this many winners before saying how many more there are. */
const NAMED = 4;

/** Awards arriving one at a time, for players, and for teams if there are any. */
export function Awards({ view }: { view: Common }) {
  const teams = hasTeams(view);
  const [who, setWho] = useState<"teams" | "players">(teams ? "teams" : "players");
  const fx = useFx();
  const awards = view.awards?.[who] ?? [];
  useEffect(() => {
    play("drumroll");
    const timers = [0, 1, 2, 3, 4].map((i) => setTimeout(() => play("ding"), 3200 + i * 600));
    const end = setTimeout(() => (play("win"), fx.confetti()), 3200 + 5 * 600);
    return () => [...timers, end].forEach(clearTimeout);
  }, [fx]);
  return (
    <section className="lg-awards">
      {teams && (
        <div className="row" role="group" aria-label="Awards for">
          <button aria-pressed={who === "teams"} onClick={() => setWho("teams")}>Teams</button>
          <button aria-pressed={who === "players"} onClick={() => setWho("players")}>Players</button>
        </div>
      )}
      <ul key={who}>
        {awards.map((a, i) => (
          <li key={a.id} style={after(3 + i * 0.6)}>
            <span className="lg-award-icon" aria-hidden="true">{AWARDS[a.id].icon}</span>
            <div>
              <h2>{AWARDS[a.id].title}</h2>
              <p>
                {a.winners.slice(0, NAMED).map((w) => who === "teams" ? <GroupTag key={w} view={view} group={w} /> : <SeatTag key={w} view={view} seat={w} />)}
                {a.winners.length > NAMED && ` and ${a.winners.length - NAMED} more`}
              </p>
              <p className="hint">{AWARDS[a.id].why(a.value)}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
} // prettier-ignore

/** The awards one student (or their team) won. */
export function myAwards(view: Common & { seat: number; group: number }): { award: Award; team: boolean }[] {
  const mine = (list: Award[] | undefined, key: number, team: boolean) =>
    (list ?? []).filter((a) => a.winners.includes(key)).map((award) => ({ award, team }));
  return [...mine(view.awards?.players, view.seat, false), ...(hasTeams(view) ? mine(view.awards?.teams, view.group, true) : [])]; // prettier-ignore
}
