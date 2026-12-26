import { useSyncExternalStore } from "react";
import { onSoundChange, play, setSound, soundOn } from "./sound";

/** Sound is off until someone presses this. */
export function SoundButton() {
  const on = useSyncExternalStore(onSoundChange, soundOn);
  return (
    <button
      aria-pressed={on}
      aria-label="Sound"
      className="fx-sound"
      onClick={() => {
        setSound(!on);
        play("pop");
      }}
    >
      {on ? "🔊" : "🔇"} <span>{on ? "Sound on" : "Sound off"}</span>
    </button>
  );
}
