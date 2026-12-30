import { useCallback, useEffect, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { openPractice, type Problem } from "../api";
import { Trouble } from "../Trouble";
import { mine } from "./mine";
import { SavedSet } from "./SavedSet";
import { CardForm } from "./SignIn";
import { useMineState } from "./useMineState";

/** A signed-in student's own practice set, inside the Practice page. It carries on with one that was begun. */
export default function SavedPractice({
  activity,
  mode,
  level,
  back,
  onGuest,
  children,
}: {
  activity: string;
  mode: string | null;
  level: number;
  back: ReactNode;
  /** Practices without saving instead, when it can't be saved. */
  onGuest: () => void;
  children: (saved: boolean) => ReactNode;
}) {
  const { home, outbox, surprises, problem } = useMineState();
  const navigate = useNavigate();
  useEffect(() => void mine.freshen(), []);
  const open = useCallback(() => openPractice({ activity, mode, level }), [activity, mode, level]);
  const other = useCallback(
    (newCard?: boolean) => {
      mine.forget();
      if (newCard) void navigate("/class");
      else void mine.load();
    },
    [navigate],
  );

  const trouble = (p: Problem, retry: () => void) => (
    <Trouble problem={p} retry={retry}>
      {p === "signed-out" && <CardForm onSignedIn={() => void mine.load()} />}
      <button onClick={onGuest}>Practice without saving</button>
      {back}
    </Trouble>
  );
  if (!home || !outbox)
    return problem ? trouble(problem, () => void mine.load()) : <div className="center-message hint">Loading…</div>;
  return (
    <SavedSet
      student={home.id}
      outbox={outbox}
      surprises={surprises}
      open={open}
      back={back}
      trouble={trouble}
      onOther={other}
      onSignedIn={() => void mine.load()}
    >
      {children}
    </SavedSet>
  );
}
