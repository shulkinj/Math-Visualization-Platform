import { useEffect } from "react";
import type { Outbox } from "./outbox";
import { useOutbox } from "./useOutbox";

/** Whether everything is saved. With `quiet`, says nothing when it is. */
export function Saving({ outbox, quiet = false }: { outbox: Outbox; quiet?: boolean }) {
  const { waiting, stuck, signedOut } = useOutbox(outbox);

  // The browser asks before closing the page while anything is waiting.
  useEffect(() => {
    if (!waiting) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [waiting]);

  const trouble = waiting > 0 && (stuck || signedOut);
  if (quiet && !trouble) return null;
  return (
    <span className={`saving ${trouble ? "waiting" : ""}`} role="status">
      {trouble ? "Not saved yet: keep this page open" : waiting ? "Saving…" : "Saved"}
    </span>
  );
}
