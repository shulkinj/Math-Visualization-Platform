import { Tex } from "../../components/Tex";
import type { HostScreenProps } from "../../multiplayer/game";
import type { HostView } from "./index";

/** The projector. Everyone can see it, so it shows only what `viewForHost` allows. */
export default function HostScreen({ view }: HostScreenProps<HostView>) {
  return (
    <div className="center-message">
      <h1>Round {view.round}</h1>
      <p style={{ fontSize: "5rem", margin: 0 }}>{view.target}</p>
      {view.phase === "pick" ? (
        <p>
          {view.picked[0]} of {view.picked[1]} have picked
        </p>
      ) : (
        <Picks picks={view.picks} target={view.target} />
      )}
    </div>
  );
}

export function Picks({ picks, target }: Pick<HostView, "picks" | "target">) {
  return (
    <ul style={{ listStyle: "none", padding: 0, fontSize: "1.3rem" }}>
      {picks.map((p) => (
        <li key={p.name}>
          {p.name}:{" "}
          <Tex>{target % p.n === 0 ? `${target} = ${p.n} \\times ${target / p.n}` : `${p.n} \\nmid ${target}`}</Tex>{" "}
          {p.points > 0 && `+${p.points}`}
        </li>
      ))}
    </ul>
  );
}
