import { useSyncExternalStore } from "react";
import { CLASS_MODE } from "../../core/classMode";
import { SESSION_CHANNEL, signedInAs, untilIn, type SignedInAs } from "../../core/signedIn";

const listeners = new Set<() => void>();
const changed = () => {
  for (const l of listeners) l();
};
let timer: ReturnType<typeof setTimeout> | undefined;
let channel: BroadcastChannel | undefined;

/** Looks again. The class pages call it after every reply, because a reply can change the cookie. */
export function lookAgain() {
  changed();
  watchTheClock();
}
const onShow = () => document.visibilityState === "visible" && lookAgain();

/** The browser says nothing when a cookie's time is up. */
function watchTheClock() {
  clearTimeout(timer);
  const until = untilIn(document.cookie);
  if (until && until.endsAt > Date.now() && listeners.size)
    timer = setTimeout(lookAgain, Math.min(until.endsAt - Date.now() + 50, 2 ** 31 - 1));
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) {
    channel = new BroadcastChannel(SESSION_CHANNEL);
    channel.onmessage = lookAgain;
    document.addEventListener("visibilitychange", onShow);
  }
  listeners.add(listener);
  watchTheClock();
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    clearTimeout(timer);
    channel?.close();
    document.removeEventListener("visibilitychange", onShow);
  };
}
const now = () => signedInAs(document.cookie, Date.now());
const never = () => () => {};
const nobody = () => null;

/** Who is signed in here, from the browser alone. Nothing is asked or sent. */
export const useSignedIn = (): SignedInAs | null =>
  useSyncExternalStore(CLASS_MODE ? subscribe : never, CLASS_MODE ? now : nobody);
