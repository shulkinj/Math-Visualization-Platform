import type { PlayerScreenProps } from "../../multiplayer/game";
import type { Action } from "./rules";
import type { PlayerView } from "./views";

/** A stand-in with the numbers only, until the real zone editor is drawn. */
export default function PlayerScreen({ view }: PlayerScreenProps<PlayerView, Action>) {
  return (
    <div className="center-message">
      <h1>
        Round {view.round} of {view.rounds}
      </h1>
      <p>You have {view.roster[view.seat][2]} points.</p>
    </div>
  );
}
