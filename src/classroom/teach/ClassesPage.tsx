import { useState } from "react";
import { Link, useNavigate } from "react-router";
import type { Card } from "../../core/classApi";
import { addClass, addSeats, deleteEverything } from "../api";
import { RosterPanel } from "../roster/RosterPanel";
import { useRoster } from "../roster/useRoster";
import { plural, showDay } from "../words";
import { CardSheet } from "./CardSheet";
import { DAY, useAction, usualYearEnd, useTeach } from "./hooks";
import { Alert, ClassForm, Sure } from "./parts";

/** `#/teach`: the list of classes. */
export function ClassesPage() {
  const { workspace, reload } = useTeach();
  const { classes } = workspace;
  const { run, busy, problem } = useAction();
  const roster = useRoster();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(classes.length === 0);
  const [seats, setSeats] = useState(30);
  const [made, setMade] = useState<{ id: string; label: string; cards: Card[] } | null>(null);
  const [now] = useState(Date.now);

  if (made)
    return (
      <CardSheet
        label={made.label}
        cards={made.cards}
        onDone={() => {
          setMade(null);
          void navigate(`/teach/class/${made.id}?tab=students`);
        }}
      />
    );

  return (
    <>
      <h1>Your classes</h1>
      <Alert problem={problem} />
      <ul className="homework-list">
        {classes.map((c) => {
          const deletedOn = c.yearEnd + 60 * DAY;
          return (
            <li key={c.id}>
              <div>
                <h3>
                  <Link to={`/teach/class/${c.id}`}>{c.label}</Link>
                </h3>
                <p className="hint">{plural(c.seats, "student")}</p>
                {c.waiting > 0 && (
                  <p>
                    <Link to={`/teach/class/${c.id}?tab=students`}>{plural(c.waiting, "nickname")} to check</Link>
                  </p>
                )}
                {deletedOn - now < 14 * DAY && (
                  <p className="control-error">
                    This class will be deleted on {showDay(deletedOn)}. Download its spreadsheet now, or change its last
                    day of school.
                  </p>
                )}
              </div>
              <span className="spacer" />
              <Link className="button-link" to={`/teach/assign?class=${c.id}`}>
                Assign homework
              </Link>
            </li>
          );
        })}
      </ul>
      {adding ? (
        <section className="class-box">
          <h2>New class</h2>
          <ClassForm
            start={{ label: "", gradebook: "done", yearEnd: usualYearEnd() }}
            save="Make the class and its cards"
            busy={busy}
            onSave={(settings) =>
              void (async () => {
                const added = await run(addClass(settings));
                if (!added) return;
                const cards = await run(addSeats(added.id, seats));
                await reload();
                setAdding(false);
                if (cards) setMade({ id: added.id, label: settings.label, cards: cards.cards });
              })()
            }
          >
            <label>
              Number of students
              <input
                type="number"
                min={1}
                max={60}
                value={seats}
                required
                onChange={(e) => setSeats(+e.target.value)}
              />
              <span className="hint">You can add more later.</span>
            </label>
          </ClassForm>
        </section>
      ) : (
        <button onClick={() => setAdding(true)}>Add a class</button>
      )}
      <RosterPanel />
      {classes.length > 0 && (
        <section>
          <h2>Delete everything</h2>
          <Sure
            label="Delete every class"
            yes="Delete everything"
            busy={busy}
            onYes={async () => {
              if (!(await run(deleteEverything()))) return;
              roster.removeFromBrowser();
              await reload();
            }}
          >
            This deletes all your classes, students, homework and results, and removes names from this browser. It can't
            be undone. Files you saved, such as spreadsheets and your roster file, are yours to delete.
          </Sure>
        </section>
      )}
    </>
  );
}
