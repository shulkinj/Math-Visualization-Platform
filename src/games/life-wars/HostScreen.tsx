import type { HostScreenProps } from "../../multiplayer/game";
import type { HostView } from "./views";

/** A stand-in with the numbers only, until the real board is drawn. */
export default function HostScreen({ view }: HostScreenProps<HostView>) {
  return (
    <div className="center-message">
      <h1>
        Round {view.round} of {view.rounds}
      </h1>
      <p>
        {view.done[0]} of {view.done[1]} are ready
      </p>
    </div>
  );
}
