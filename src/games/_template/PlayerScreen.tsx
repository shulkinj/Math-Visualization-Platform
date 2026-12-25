import type { PlayerScreenProps } from "../../multiplayer/game";
import { Picks } from "./HostScreen";
import type { Action, PlayerView } from "./index";

export default function PlayerScreen({ view, act, paused }: PlayerScreenProps<PlayerView, Action>) {
  return (
    <div className="center-message">
      <p style={{ fontSize: "4rem", margin: 0 }}>{view.target}</p>
      {view.phase !== "pick" ? (
        <Picks picks={view.picks} target={view.target} />
      ) : view.mine !== null ? (
        <p>You picked {view.mine}. Waiting for the others…</p>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 64px)", gap: 8 }}>
          {Array.from({ length: view.target }, (_, i) => i + 1).map((n) => (
            <button key={n} disabled={paused} onClick={() => act({ type: "pick", round: view.round, n })}>
              {n}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
