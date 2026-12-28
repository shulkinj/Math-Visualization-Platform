import { useLayoutEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { SiteFooter } from "../../components/SiteFooter";
import { readCardCode, showCardCode } from "../../core/cardCode";
import { signInWithCard } from "../api";
import { tellOtherTabs } from "../useSession";
import { problemLine } from "../words";

/** `#/class` when nobody is signed in. A card's QR code opens it with the code filled in. */
export function SignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const [scanned] = useState(() => readCardCode(search.get("card") ?? ""));
  // Out of the address bar at once, so the next person at this computer can't see it there.
  const inAddress = search.has("card");
  useLayoutEffect(() => {
    if (inAddress) void navigate("/class", { replace: true });
  }, [inAddress, navigate]);
  return (
    <div className="center-message">
      <h1>Student sign-in</h1>
      <CardForm scanned={scanned} onSignedIn={onSignedIn} />
      <p className="hint class-detail">The code is on the card your teacher gave you. Lost it? Ask for a new one.</p>
      <Link to="/">See all activities</Link>
      <SiteFooter />
    </div>
  );
}

/** Also used in the middle of homework, when a student's sign-in has run out. */
export function CardForm({ scanned = null, onSignedIn }: { scanned?: string | null; onSignedIn: () => void }) {
  const [code, setCode] = useState(scanned ? showCardCode(scanned) : "");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!readCardCode(code)) return setProblem("A code has 12 letters and numbers, like ABCD-EFGH-JKMN.");
    setBusy(true);
    const reply = await signInWithCard(code);
    setBusy(false);
    if (!reply.ok) return setProblem(problemLine(reply.problem));
    tellOtherTabs();
    onSignedIn();
  };

  return (
    <form className="card-form" onSubmit={(e) => void submit(e)}>
      <label htmlFor="card-code">Your card's code</label>
      <input
        id="card-code"
        type="text"
        value={code}
        placeholder="ABCD-EFGH-JKMN"
        // Not offered to the next person at this computer.
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        autoFocus
        onChange={(e) => {
          setProblem(null);
          setCode(e.target.value);
        }}
      />
      <button className="primary" disabled={busy}>
        {busy ? "Signing in…" : "Sign in"}
      </button>
      {problem && (
        <p className="control-error" role="alert">
          {problem}
        </p>
      )}
    </form>
  );
}
