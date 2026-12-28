import { useState } from "react";
import { TexText } from "../Tex";
import "./puzzles.css";

export interface HintButtonProps {
  /** The most useful hint right now, or null if there's none. It can change as the student works. */
  hint: string | null;
  /** A hint was taken. In practice, call `practice.useHint()` here. Showing the same one again doesn't count. */
  onTake?: () => void;
}

/** Shows a hint when it's asked for. The words stay until another one replaces them. Give it a new key for each puzzle. */
export function HintButton({ hint, onTake }: HintButtonProps) {
  const [shown, setShown] = useState<string | null>(null);
  const none = hint === null || hint === shown;
  return (
    <div className="pz-hint">
      <button
        type="button"
        aria-disabled={none}
        onClick={() => {
          if (none) return;
          setShown(hint);
          onTake?.();
        }}
      >
        {shown === null ? "Hint" : "Another hint"}
      </button>
      <div role="status">
        {shown !== null && (
          <p className="pz-said hint-tone">
            <TexText>{shown}</TexText>
          </p>
        )}
      </div>
    </div>
  );
}
