import { useState } from "react";

/** What came of trying to sign out. A number is how many answers aren't saved yet, so nobody was signed out. */
export type Leaving = "left" | "failed" | number;

/** A student's seat, when it's known. */
export interface WhoHere {
  seat: number;
  nickname: string | null;
}

/** The right of the top bar for someone signed in. `leave(true)` signs out even with unsaved answers. */
export function SignOut({
  role,
  who = null,
  leave,
}: {
  role: "student" | "teacher";
  who?: WhoHere | null;
  leave: (anyway: boolean) => Promise<Leaving>;
}) {
  const [came, setCame] = useState<Leaving | null>(null);
  const [busy, setBusy] = useState(false);
  const go = async (anyway: boolean) => {
    setBusy(true);
    setCame(await leave(anyway));
    setBusy(false);
  };
  return (
    <div className="site-sign-in">
      {who && (
        <span className="site-who">
          <i>You're </i>
          {who.nickname && (
            <>
              <b>{who.nickname}</b>,{" "}
            </>
          )}
          {who.nickname ? `Seat ${who.seat}` : <b>Seat {who.seat}</b>}
        </span>
      )}
      <button disabled={busy} onClick={() => void go(false)}>
        {role === "student" && <span>Not you? </span>}Sign out
      </button>
      {typeof came === "number" && (
        <div className="site-ask" role="alertdialog" aria-label="Unsaved work">
          <p>
            {came} {came === 1 ? "answer isn't" : "answers aren't"} saved yet. If you sign out,{" "}
            {came === 1 ? "it" : "they"} will wait on this computer until you sign in here again.
          </p>
          <div className="row">
            <button className="primary" autoFocus onClick={() => setCame(null)}>
              Stay signed in
            </button>
            <button disabled={busy} onClick={() => void go(true)}>
              Sign out anyway
            </button>
          </div>
        </div>
      )}
      {came === "failed" && (
        <p className="site-ask" role="alert">
          Signing out didn't work. Try again, or close the whole browser.
        </p>
      )}
    </div>
  );
}
