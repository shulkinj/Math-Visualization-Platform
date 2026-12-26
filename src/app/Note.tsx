import { useEffect, useState } from "react";

/** A short message from the game, shown for a few seconds. */
export function Note({ note }: { note: { n: number; text: string } | null | undefined }) {
  const [hidden, setHidden] = useState(0);
  const n = note?.n ?? 0;
  useEffect(() => {
    if (!n) return;
    const t = setTimeout(() => setHidden(n), 5000);
    return () => clearTimeout(t);
  }, [n]);
  return (
    <div role="status" aria-live="polite">
      {note && note.n > hidden && <p className="mp-note">{note.text}</p>}
    </div>
  );
}
