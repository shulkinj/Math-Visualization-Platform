import { useSyncExternalStore } from "react";
import { onSoundChange, play, setSound, soundOn } from "./sound";

/** Sound is off until someone presses this. */
export function SoundButton() {
  const on = useSyncExternalStore(onSoundChange, soundOn);
  return (
    <button
      aria-pressed={on}
      onClick={() => {
        setSound(!on);
        play("pop");
      }}
    >
      {on ? "🔊 Sound on" : "🔇 Sound off"}
    </button>
  );
}
