import { useState, type FormEvent } from "react";
import type { MyNickname } from "../../core/classApi";
import { NAME_LENGTH, tidyName } from "../../core/nickname";
import { askForNickname } from "../api";
import { problemLine } from "../words";

/** Where a student asks for a nickname. Nobody else sees one until the teacher says yes. */
export function Nickname({ nickname, reload }: { nickname: MyNickname; reload: () => Promise<void> }) {
  const { approved, proposed, refused } = nickname;
  const [choosing, setChoosing] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const ask = async (name: string | null) => {
    setBusy(true);
    const reply = await askForNickname(name);
    if (reply.ok) {
      await reload();
      setChoosing(false);
      setTyped("");
    }
    setProblem(reply.ok ? null : problemLine(reply.problem));
    setBusy(false);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const tidy = tidyName(typed);
    if (tidy.ok) void ask(tidy.name);
    else setProblem(tidy.why);
  };

  return (
    <section className="class-box nickname">
      <h2>Your nickname</h2>
      {approved && (
        <p>
          You're <b>{approved.name}</b>. When you join a class game on this computer, you can choose it.
        </p>
      )}
      {proposed && (
        <p role="status">
          <b>{proposed}</b> is waiting for your teacher to say yes. Only the two of you can see it.
        </p>
      )}
      {refused && !proposed && <p role="status">Your teacher said no to that nickname. You can ask for another.</p>}
      {choosing || (!approved && !proposed) ? (
        <form className="row wrap" onSubmit={submit}>
          <input
            type="text"
            aria-label="Nickname"
            autoComplete="off"
            autoFocus={choosing}
            value={typed}
            maxLength={NAME_LENGTH.max}
            onChange={(e) => {
              setProblem(null);
              setTyped(e.target.value);
            }}
          />
          <button disabled={busy || typed.trim().length < NAME_LENGTH.min}>Ask my teacher</button>
          {choosing && (
            <button type="button" onClick={() => (setChoosing(false), setProblem(null))}>
              Cancel
            </button>
          )}
        </form>
      ) : (
        <div className="row wrap">
          <button disabled={busy} onClick={() => setChoosing(true)}>
            Ask for a different one
          </button>
          {proposed && (
            <button disabled={busy} onClick={() => void ask(null)}>
              Take it back
            </button>
          )}
        </div>
      )}
      {problem && (
        <p className="control-error" role="alert">
          {problem}
        </p>
      )}
      <p className="hint">Make something up. Don't use your real name.</p>
    </section>
  );
}
