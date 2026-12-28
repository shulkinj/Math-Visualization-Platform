import { useEffect } from "react";
import { Badge, play, useFx } from "../../components/fx";
import { hasTeams, listed, Ranks, rowsFor } from "./ui";
import type { Common, PlayerView } from "./views";

/** "Comets win!", or who tied. */
export function headline(view: Common): string {
  const rows = rowsFor(view, view.groups.map(([score]) => score)); // prettier-ignore
  const top = Math.max(...rows.map((r) => r.n));
  if (!top) return "That's the game!";
  const won = rows.filter((r) => r.n === top);
  if (won.length > 1) return `${listed(won.map((r) => r.name))} tie for first!`;
  return `${won[0].name} ${hasTeams(view) ? "win" : "wins"}!`;
}

const HOW_MANY = 5;

/** The projector at the end: who won, the scores, and the awards. */
export function Final({ view, patterns }: { view: Common; patterns: boolean }) {
  const fx = useFx();
  useEffect(() => {
    fx.confetti();
    return play("win");
  }, []); // oxlint-disable-line react-hooks/exhaustive-deps
  const top = view.roster.map(([name, group, score], seat) => ({ name, group, score, seat })).filter((p) => p.score > 0).sort((a, b) => b.score - a.score).slice(0, HOW_MANY);
  return (
    <main className="lw-center">
      <h1 className="lw-won">{headline(view)}</h1>
      <div className="lw-final">
        <div>
          <Ranks title="Final scores" rows={rowsFor(view, view.groups.map(([score]) => score))} show={hasTeams(view) ? 6 : 10} patterns={patterns} />
          {hasTeams(view) && top.length > 0 && (
            <section className="lw-top-players">
              <h2>Most points</h2>
              <ol>
                {top.map((p) => <li key={p.seat}><Badge seat={p.seat} group={p.group} /><span>{p.name}</span><strong>{p.score}</strong></li>)}
              </ol>
            </section>
          )}
        </div>
        <Awards view={view} />
      </div>
    </main>
  );
} // prettier-ignore

export function Awards({ view, mine }: { view: Common; mine?: number }) {
  if (!view.awards?.length) return null;
  return (
    <section className="lw-awards">
      <h2>Awards</h2>
      <ul>
        {view.awards.map(([name, why, seats]) => (
          <li key={name} data-mine={(mine !== undefined && seats.includes(mine)) || undefined}>
            <h3>{name}</h3>
            <p className="lw-winner">
              {seats.slice(0, 3).map((s) => <Badge key={s} seat={s} group={view.roster[s][1]} />)}
              {listed(seats.map((s) => (s === mine ? "You" : view.roster[s][0])))}
            </p>
            <p>{why}</p>
          </li>
        ))}
      </ul>
    </section>
  );
} // prettier-ignore

/** What a student sees at the end, above the scores. */
export function MyFinal({ view }: { view: PlayerView }) {
  const mine = view.groups[view.group][0];
  const place = 1 + view.groups.filter(([score]) => score > mine).length;
  const won = place === 1 && mine > 0;
  const yours = view.awards?.filter(([, , seats]) => seats.includes(view.seat)).length ?? 0;
  const team = hasTeams(view);
  return (
    <div>
      <h1 className="lw-won">{won ? (team ? "Your team won!" : "You won!") : headline(view)}</h1>
      <p>
        You scored <strong>{view.roster[view.seat][2]}</strong>
        {team ? ` of your team's ${mine} points.` : ` and came ${ordinal(place)} of ${view.groups.length}.`}
        {yours > 0 && ` You also won ${yours === 1 ? "an award" : `${yours} awards`}.`}
      </p>
    </div>
  );
} // prettier-ignore

function ordinal(n: number): string {
  const teen = Math.floor(n / 10) % 10 === 1;
  return `${n}${(!teen && ["", "st", "nd", "rd"][n % 10]) || "th"}`;
}
