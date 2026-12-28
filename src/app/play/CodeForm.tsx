import { useState } from "react";
import { useNavigate } from "react-router";
import { normalizeRoomCode, ROOM_CODE_LENGTH } from "../../multiplayer/protocol";
import "../multiplayer.css";
import { usePlayStore } from "./playStore";

/** Where a student types the code on the board. On the Play page, and by itself when a code didn't work. */
export function CodeForm({
  heading: Heading,
  className,
  problem = null,
  failed = null,
}: {
  heading: "h1" | "h2";
  className: string;
  problem?: string | null;
  /** The code that didn't work. */
  failed?: string | null;
}) {
  const navigate = useNavigate();
  const { reset, join } = usePlayStore();
  const [text, setText] = useState(failed ?? "");
  const [bad, setBad] = useState(false);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = normalizeRoomCode(text);
    if (!code) return setBad(true);
    reset();
    if (code === failed) void join(code);
    else void navigate(`/play/${code}`);
  };
  const wrong = bad ? "Codes are 4 letters, with no vowels." : problem;
  return (
    <form className={className} onSubmit={submit}>
      <Heading>Join a game</Heading>
      <label htmlFor="room-code">Type the code on the board</label>
      <input
        id="room-code"
        className="mp-code-input"
        type="text"
        value={text}
        maxLength={ROOM_CODE_LENGTH + 2}
        autoFocus
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        onChange={(e) => (setText(e.target.value.toUpperCase()), setBad(false))}
      />
      <button className="primary mp-big" type="submit">
        Join
      </button>
      {wrong && (
        <p className="control-error" role="alert">
          {wrong}
        </p>
      )}
    </form>
  );
}
