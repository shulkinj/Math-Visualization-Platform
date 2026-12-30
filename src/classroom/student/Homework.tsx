import { useCallback, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { openSet } from "../api";
import { Trouble } from "../Trouble";
import { mine } from "./mine";
import type { Outbox } from "./outbox";
import { SavedSet } from "./SavedSet";

/** `#/class/a/:assignment`: works through homework, or an extra set. Finished homework opens as a list of answers. */
export default function Homework(props: {
  student: string;
  outbox: Outbox;
  surprises: number;
  /** Nobody is signed in any more, or someone else is. */
  onOther: () => void;
  onSignedIn: () => void;
}) {
  const { assignment = "", kind: wanted } = useParams();
  const kind = wanted === "extra" ? "extra" : "required";
  const navigate = useNavigate();
  const [extra, setExtra] = useState(false);
  const [again, setAgain] = useState(0);
  const { onOther } = props;

  // `again` asks for the next extra set.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const open = useCallback(() => openSet(assignment, kind), [assignment, kind, again]);
  const finished = useCallback(() => {
    void mine.load().then(() => {
      setExtra(!!mine.get().home?.assignments.find((a) => a.id === assignment)?.extra);
    });
  }, [assignment]);
  const other = useCallback(
    (newCard?: boolean) => {
      // Otherwise it stays here, so that signing in leads straight back to this homework.
      if (newCard) void navigate("/class");
      onOther();
    },
    [navigate, onOther],
  );

  return (
    <SavedSet
      {...props}
      open={open}
      back={<Link to="/class">← My work</Link>}
      trouble={(problem, retry) => (
        <Trouble problem={problem} retry={retry}>
          <Link to="/class">Back to My work</Link>
        </Trouble>
      )}
      onFinished={finished}
      onOther={other}
    >
      {(saved) => (
        <>
          {extra && saved && (
            <button
              className="primary"
              onClick={() =>
                kind === "required" ? void navigate(`/class/a/${assignment}/extra`) : setAgain((n) => n + 1)
              }
            >
              New practice set
            </button>
          )}
          <Link className="button-link" to="/class">
            Back to My work
          </Link>
        </>
      )}
    </SavedSet>
  );
}
